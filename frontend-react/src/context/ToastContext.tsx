import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import type { InsufficientStockDetail, ParsedApiError } from "../types/api";

export interface ToastMessage {
  id: string;
  type: "success" | "error";
  title: string;
  message: string;
  stockDetails?: InsufficientStockDetail[];
}

interface ToastContextValue {
  showSuccess: (message: string, title?: string) => void;
  showError: (error: ParsedApiError | string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function isStockDetailArray(val: unknown): val is InsufficientStockDetail[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    typeof val[0] === "object" &&
    val[0] !== null &&
    "product" in val[0] &&
    "requested" in val[0] &&
    "available" in val[0]
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      const duration = toast.stockDetails ? 8000 : 5000;
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  const showSuccess = useCallback(
    (message: string, title = "Success") => {
      addToast({ type: "success", title, message });
    },
    [addToast]
  );

  const showError = useCallback(
    (error: ParsedApiError | string, title?: string) => {
      if (typeof error === "string") {
        addToast({ type: "error", title: title ?? "Error", message: error });
        return;
      }
      const stockDetails = isStockDetailArray(error.details)
        ? error.details
        : undefined;
      addToast({
        type: "error",
        title:
          title ??
          (error.code === "insufficient_stock"
            ? "Insufficient Stock"
            : "Action Failed"),
        message: error.message,
        stockDetails,
      });
    },
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ showSuccess, showError }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-md flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            className={`rounded-xl border p-4 shadow-lg transition-all ${
              toast.type === "success"
                ? "border-emerald-200 bg-white text-slate-800"
                : "border-rose-200 bg-white text-slate-800"
            }`}
          >
            <div className="flex items-start gap-3">
              {toast.type === "success" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  {toast.title}
                </p>
                <p className="mt-0.5 text-sm text-slate-600">{toast.message}</p>
                {toast.stockDetails && (
                  <div className="mt-2.5 overflow-hidden rounded-lg border border-rose-100 bg-rose-50/70">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-rose-100/70 text-rose-900">
                        <tr>
                          <th className="px-2.5 py-1.5 font-semibold">SKU</th>
                          <th className="px-2.5 py-1.5 font-semibold">Requested</th>
                          <th className="px-2.5 py-1.5 font-semibold">Available</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rose-100 text-rose-950">
                        {toast.stockDetails.map((d) => (
                          <tr key={d.product}>
                            <td className="px-2.5 py-1.5 font-mono font-medium">
                              {d.product}
                            </td>
                            <td className="px-2.5 py-1.5">{d.requested}</td>
                            <td className="px-2.5 py-1.5 font-semibold">
                              {d.available}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return ctx;
}
