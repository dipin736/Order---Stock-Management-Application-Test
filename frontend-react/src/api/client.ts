import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import type { ParsedApiError } from "../types/api";

const STORAGE_KEYS = {
  ACCESS: "opsdesk_access_token",
  REFRESH: "opsdesk_refresh_token",
  REMEMBER: "opsdesk_remember_session",
};

export function getStoredToken(key: "ACCESS" | "REFRESH"): string | null {
  return (
    localStorage.getItem(STORAGE_KEYS[key]) ??
    sessionStorage.getItem(STORAGE_KEYS[key])
  );
}

export function setStoredTokens(
  access: string,
  refresh: string,
  remember: boolean
): void {
  clearStoredTokens();
  const target = remember ? localStorage : sessionStorage;
  target.setItem(STORAGE_KEYS.ACCESS, access);
  target.setItem(STORAGE_KEYS.REFRESH, refresh);
  localStorage.setItem(STORAGE_KEYS.REMEMBER, remember ? "1" : "0");
}

export function updateStoredAccessToken(access: string): void {
  const remember = localStorage.getItem(STORAGE_KEYS.REMEMBER) !== "0";
  const target = remember ? localStorage : sessionStorage;
  target.setItem(STORAGE_KEYS.ACCESS, access);
}

export function clearStoredTokens(): void {
  localStorage.removeItem(STORAGE_KEYS.ACCESS);
  localStorage.removeItem(STORAGE_KEYS.REFRESH);
  sessionStorage.removeItem(STORAGE_KEYS.ACCESS);
  sessionStorage.removeItem(STORAGE_KEYS.REFRESH);
}

const baseURL = import.meta.env.VITE_API_BASE_URL || "";

export const apiClient = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
});

let refreshPromise: Promise<string | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function registerUnauthorizedHandler(cb: () => void): void {
  onUnauthorizedCallback = cb;
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getStoredToken("ACCESS");
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/api/auth/login/") &&
      !originalRequest.url?.includes("/api/auth/refresh/")
    ) {
      originalRequest._retry = true;
      const refresh = getStoredToken("REFRESH");

      if (!refresh) {
        clearStoredTokens();
        onUnauthorizedCallback?.();
        return Promise.reject(error);
      }

      // 401 token refreshe.
      if (!refreshPromise) {
        refreshPromise = axios
          .post<{ access: string }>(`${baseURL}/api/auth/refresh/`, {
            refresh,
          })
          .then((res) => {
            updateStoredAccessToken(res.data.access);
            return res.data.access;
          })
          .catch(() => {
            clearStoredTokens();
            onUnauthorizedCallback?.();
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newToken = await refreshPromise;
      if (newToken && originalRequest.headers) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

export function parseApiError(error: unknown): ParsedApiError {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { code?: string; message?: string; details?: unknown; detail?: string }
      | undefined;
    if (data && (data.message || data.code)) {
      return {
        code: data.code ?? "api_error",
        message: data.message ?? "Request failed.",
        details: data.details,
        status: error.response?.status,
      };
    }
    if (data?.detail) {
      return {
        code: "api_error",
        message: data.detail,
        status: error.response?.status,
      };
    }
    return {
      code: "network_error",
      message: error.message || "Network error occurred.",
      status: error.response?.status,
    };
  }
  return {
    code: "unknown_error",
    message: error instanceof Error ? error.message : "An unexpected error occurred.",
  };
}
