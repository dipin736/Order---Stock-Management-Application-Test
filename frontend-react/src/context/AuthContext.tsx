import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  clearStoredTokens,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredTokens,
} from "../api/client";
import { fetchMeApi, loginApi } from "../api/endpoints";
import type { Order, UserProfile, UserRole } from "../types/api";

interface AuthContextValue {
  user: UserProfile | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => void;
  canManageProducts: boolean;
  canViewAllProducts: boolean;
  canAdjustStock: boolean;
  canManageCustomers: boolean;
  canCreateOrders: boolean;
  canEditDraftOrder: (order: Order) => boolean;
  canConfirmOrder: (order: Order) => boolean;
  canCancelOrder: (order: Order) => boolean;
  canShipOrders: boolean;
  canDeliverOrders: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(getStoredToken("ACCESS"))
  );

  const logout = useCallback(() => {
    clearStoredTokens();
    setUser(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(logout);
  }, [logout]);

  useEffect(() => {
    const token = getStoredToken("ACCESS");
    if (!token) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    fetchMeApi()
      .then((profile) => {
        if (!cancelled) setUser(profile);
      })
      .catch(() => {
        if (!cancelled) {
          clearStoredTokens();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string, remember = true) => {
      const res = await loginApi(username, password);
      setStoredTokens(res.access, res.refresh, remember);
      setUser(res.user);
    },
    []
  );

  const role = user?.role ?? null;

  const value = useMemo<AuthContextValue>(() => {
    // UI permission - 403.
    const isAdmin = role === "Admin";
    const isSales = role === "Sales User";
    const isInventory = role === "Inventory Manager";

    const ownsOrAdmin = (order: Order) =>
      isAdmin || (isSales && order.created_by === user?.id);

    return {
      user,
      role,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      logout,
      canManageProducts: isAdmin,
      canViewAllProducts: isAdmin || isInventory,
      canAdjustStock: isAdmin || isInventory,
      canManageCustomers: isAdmin || isSales,
      canCreateOrders: isAdmin || isSales,
      canEditDraftOrder: (order) =>
        order.status === "DRAFT" && ownsOrAdmin(order),
      canConfirmOrder: (order) =>
        order.status === "DRAFT" && ownsOrAdmin(order),
      canCancelOrder: (order) =>
        (order.status === "DRAFT" || order.status === "CONFIRMED") &&
        ownsOrAdmin(order),
      canShipOrders: isAdmin || isInventory,
      canDeliverOrders: isAdmin,
    };
  }, [user, role, isLoading, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
