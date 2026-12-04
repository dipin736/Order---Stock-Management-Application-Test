import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { parseApiError } from "../api/client";
import {
  createOrder,
  fetchCustomers,
  fetchProducts,
  updateOrder,
} from "../api/endpoints";
import { useToast } from "../context/ToastContext";
import type { Order } from "../types/api";

interface DraftLine {
  productId: string;
  quantity: string;
}

export function OrderBuilderModal({
  existingOrder,
  onClose,
  onSaved,
}: {
  existingOrder?: Order | null;
  onClose: () => void;
  onSaved?: (order: Order) => void;
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const customersQuery = useQuery({
    queryKey: ["customers", { is_active: "true", page_size: 100 }],
    queryFn: () => fetchCustomers({ is_active: "true", page_size: 100 }),
  });

  const productsQuery = useQuery({
    queryKey: ["products", { is_active: "true", page_size: 100 }],
    queryFn: () => fetchProducts({ is_active: "true", page_size: 100 }),
  });

  const [customerId, setCustomerId] = useState<string>(
    existingOrder ? String(existingOrder.customer) : ""
  );
  const [orderDate, setOrderDate] = useState<string>(
    existingOrder?.order_date ?? new Date().toISOString().slice(0, 10)
  );
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (existingOrder && existingOrder.items.length > 0) {
      return existingOrder.items.map((item) => ({
        productId: String(item.product),
        quantity: String(item.quantity),
      }));
    }
    return [{ productId: "", quantity: "1" }];
  });

  const activeCustomers = customersQuery.data?.results ?? [];
  const activeProducts = productsQuery.data?.results ?? [];

  const productsById = useMemo(() => {
    const map = new Map<string, (typeof activeProducts)[number]>();
    for (const p of activeProducts) {
      map.set(String(p.id), p);
    }
    return map;
  }, [activeProducts]);

  const selectedProductIds = useMemo(
    () => new Set(lines.map((l) => l.productId).filter(Boolean)),
    [lines]
  );

  const computedTotal = useMemo(() => {
    return lines.reduce((sum, line) => {
      const product = productsById.get(line.productId);
      if (!product) return sum;
      const qty = Math.max(0, Number(line.quantity) || 0);
      return sum + Number(product.unit_price) * qty;
    }, 0);
  }, [lines, productsById]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        customer: Number(customerId),
        order_date: orderDate || undefined,
        items: lines.map((l) => ({
          product: Number(l.productId),
          quantity: Number(l.quantity),
        })),
      };
      return existingOrder
        ? updateOrder(existingOrder.id, payload)
        : createOrder(payload);
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order", String(saved.id)] });
      showSuccess(
        existingOrder
          ? `Updated draft ${saved.order_number}.`
          : `Created draft ${saved.order_number}.`
      );
      onSaved?.(saved);
      onClose();
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const handleAddLine = () => {
    setLines((prev) => [...prev, { productId: "", quantity: "1" }]);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLineChange = (
    idx: number,
    patch: Partial<DraftLine>
  ) => {
    setLines((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      showError("Please select an active customer.");
      return;
    }
    if (
      lines.length === 0 ||
      lines.some((l) => !l.productId || (Number(l.quantity) || 0) < 1)
    ) {
      showError("Every line item must select a product and have quantity >= 1.");
      return;
    }
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {existingOrder
                ? `Edit Draft ${existingOrder.order_number}`
                : "Create New Sales Order"}
            </h2>
            <p className="text-xs text-slate-500">
              Unit prices snapshot from the active catalog; server calculates final totals.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="order-customer"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer *
              </label>
              <select
                id="order-customer"
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select active customer...</option>
                {activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="order-date"
                className="block text-xs font-semibold text-slate-700"
              >
                Order Date
              </label>
              <input
                id="order-date"
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Order Line Items
              </span>
              <button
                type="button"
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </div>

            <div className="mt-2 space-y-2.5">
              {lines.map((line, idx) => {
                const product = productsById.get(line.productId);
                const unitPrice = product ? Number(product.unit_price) : 0;
                const lineTotal = unitPrice * (Number(line.quantity) || 0);

                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <select
                        aria-label={`Line ${idx + 1} product`}
                        value={line.productId}
                        onChange={(e) =>
                          handleLineChange(idx, { productId: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                      >
                        <option value="">Select product...</option>
                        {activeProducts.map((p) => {
                          const takenElsewhere =
                            selectedProductIds.has(String(p.id)) &&
                            String(p.id) !== line.productId;
                          return (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={takenElsewhere}
                            >
                              {p.sku} — {p.name} (${Number(p.unit_price).toFixed(2)} · Stock: {p.stock_quantity})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <input
                        aria-label={`Line ${idx + 1} quantity`}
                        type="number"
                        min={1}
                        step={1}
                        value={line.quantity}
                        onChange={(e) =>
                          handleLineChange(idx, {
                            quantity: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                      />
                    </div>

                    <div className="col-span-6 text-right sm:col-span-3">
                      <p className="text-xs text-slate-400">
                        @${unitPrice.toFixed(2)}
                      </p>
                      <p className="text-sm font-semibold text-slate-900">
                        ${lineTotal.toFixed(2)}
                      </p>
                    </div>

                    <div className="col-span-2 text-right sm:col-span-1">
                      <button
                        type="button"
                        disabled={lines.length === 1}
                        onClick={() => handleRemoveLine(idx)}
                        aria-label={`Remove line ${idx + 1}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-sm font-medium text-slate-600">
              Estimated Order Total
            </span>
            <span className="text-xl font-bold text-slate-900">
              ${computedTotal.toFixed(2)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {mutation.isPending
                ? "Saving..."
                : existingOrder
                ? "Update Draft"
                : "Create Draft Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
