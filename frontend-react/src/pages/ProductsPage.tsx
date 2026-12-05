import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Boxes,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { parseApiError } from "../api/client";
import {
  adjustProductStock,
  createProduct,
  deactivateProduct,
  fetchProductAdjustments,
  fetchProductCategories,
  fetchProducts,
  updateProduct,
} from "../api/endpoints";
import { TableSkeleton } from "../components/Skeletons";
import { ProductStatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { Product, ProductPayload } from "../types/api";

export function ProductsPage() {
  const { canManageProducts, canViewAllProducts, canAdjustStock } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "low_stock">("all");

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Product | null>(null);

  const queryParams = useMemo(() => {
    const params: Record<string, string | number> = { page };
    if (search.trim()) params.search = search.trim();
    if (category) params.category = category;
    if (!canViewAllProducts) {
      params.is_active = "true";
    } else {
      if (statusFilter === "active") params.is_active = "true";
      if (statusFilter === "inactive") params.is_active = "false";
    }
    if (statusFilter === "low_stock") params.low_stock = "true";
    return params;
  }, [page, search, category, statusFilter, canViewAllProducts]);

  const productsQuery = useQuery({
    queryKey: ["products", queryParams],
    queryFn: () => fetchProducts(queryParams),
  });

  const categoriesQuery = useQuery({
    queryKey: ["product-categories"],
    queryFn: fetchProductCategories,
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateProduct,
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      showSuccess(`Product ${updated.sku} deactivated.`);
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const showActionsColumn = canAdjustStock || canManageProducts;
  const products = productsQuery.data?.results ?? [];
  const totalCount = productsQuery.data?.count ?? 0;
  const activeOnPage = products.filter((p) => p.is_active).length;
  const lowStockOnPage = products.filter((p) => p.is_active && p.is_low_stock).length;
  const unitsOnPage = products.reduce((sum, p) => sum + p.stock_quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Product Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {canViewAllProducts
              ? "Manage catalog SKUs, adjust warehouse stock levels, and deactivate discontinued items."
              : "Browse active catalog SKUs, unit prices, and real-time warehouse availability."}
          </p>
        </div>
        {canManageProducts && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        )}
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {canViewAllProducts ? "Catalog Results" : "Active Products"}
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-slate-900">
              {totalCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {canViewAllProducts
                ? `${activeOnPage} active on current page`
                : "Active catalog only"}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Package className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Low Stock Alerts
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-amber-600">
              {lowStockOnPage}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              At or below reorder threshold
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Units On Hand (Page)
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-slate-900">
              {unitsOnPage.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {categoriesQuery.data?.length ?? 0} categories
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Boxes className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by SKU or product name..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
            >
              <option value="">All Categories</option>
              {(categoriesQuery.data ?? []).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as "all" | "active" | "inactive" | "low_stock"
                );
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
            >
              {canViewAllProducts ? (
                <>
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="inactive">Inactive</option>
                </>
              ) : (
                <>
                  <option value="all">Active Only</option>
                  <option value="low_stock">Low Stock</option>
                </>
              )}
            </select>
          </div>
        </div>

        {productsQuery.isLoading ? (
          <TableSkeleton rows={6} cols={showActionsColumn ? 7 : 6} />
        ) : products.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No products matched your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Unit Price</th>
                  <th className="px-5 py-3 text-right">Stock Level</th>
                  <th className="px-5 py-3">Status</th>
                  {showActionsColumn && (
                    <th className="px-5 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => (
                  <tr key={product.id} className="transition hover:bg-slate-50/90">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200/80">
                        {product.sku}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">
                        {product.name}
                      </p>
                      {product.description && (
                        <p className="max-w-md truncate text-xs text-slate-500">
                          {product.description}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span className="inline-flex rounded-md bg-brand-50/70 px-2.5 py-0.5 text-xs font-medium text-brand-700">
                        {product.category}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                      ${Number(product.unit_price).toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums">
                      <span
                        className={`font-bold ${
                          product.is_low_stock
                            ? "text-amber-600"
                            : "text-slate-900"
                        }`}
                      >
                        {product.stock_quantity}
                      </span>
                      <span className="ml-1.5 text-xs text-slate-400">
                        (min {product.reorder_level})
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <ProductStatusBadge
                        isActive={product.is_active}
                        isLowStock={product.is_low_stock}
                      />
                    </td>
                    {showActionsColumn && (
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canAdjustStock && (
                            <>
                              <button
                                type="button"
                                onClick={() => setAdjustTarget(product)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Adjust
                              </button>
                              <button
                                type="button"
                                onClick={() => setHistoryTarget(product)}
                                title="Stock adjustment history"
                                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <History className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {canManageProducts && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingProduct(product)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              {product.is_active && (
                                <button
                                  type="button"
                                  disabled={deactivateMutation.isPending}
                                  onClick={() =>
                                    deactivateMutation.mutate(product.id)
                                  }
                                  className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  Deactivate
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {products.length} of {totalCount} products (Page {page})
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!productsQuery.data?.previous}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!productsQuery.data?.next}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {(showCreateModal || editingProduct) && (
        <ProductFormModal
          product={editingProduct}
          onClose={() => {
            setShowCreateModal(false);
            setEditingProduct(null);
          }}
        />
      )}

      {adjustTarget && (
        <StockAdjustModal
          product={adjustTarget}
          onClose={() => setAdjustTarget(null)}
        />
      )}

      {historyTarget && (
        <StockHistoryModal
          product={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />
      )}
    </div>
  );
}

function ProductFormModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [unitPrice, setUnitPrice] = useState(product?.unit_price ?? "");
  const [stockQuantity, setStockQuantity] = useState(
    String(product?.stock_quantity ?? 0)
  );
  const [reorderLevel, setReorderLevel] = useState(
    String(product?.reorder_level ?? 5)
  );
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  const mutation = useMutation({
    mutationFn: (payload: ProductPayload) =>
      product ? updateProduct(product.id, payload) : createProduct(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["product-categories"] });
      showSuccess(
        product ? `Updated ${saved.sku}.` : `Created product ${saved.sku}.`
      );
      onClose();
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      name: name.trim(),
      sku: sku.trim(),
      category: category.trim(),
      description: description.trim(),
      unit_price: unitPrice,
      stock_quantity: Number(stockQuantity),
      reorder_level: Number(reorderLevel),
      is_active: isActive,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">
            {product ? `Edit ${product.sku}` : "Add New Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                SKU *
              </label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="EL-100"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <input
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Electronics"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Product Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Wireless Barcode Scanner"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Unit Price ($) *
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Stock Qty *
              </label>
              <input
                required
                type="number"
                min="0"
                step="1"
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Reorder Level *
              </label>
              <input
                required
                type="number"
                min="0"
                step="1"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {product && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              Product is active
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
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
              {mutation.isPending ? "Saving..." : "Save Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StockAdjustModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [changeQty, setChangeQty] = useState("0");
  const [reason, setReason] = useState("");

  const parsedChange = Number.parseInt(changeQty || "0", 10);
  const projected =
    Number.isNaN(parsedChange) ? product.stock_quantity : product.stock_quantity + parsedChange;

  const mutation = useMutation({
    mutationFn: () =>
      adjustProductStock(product.id, {
        change_quantity: parsedChange,
        reason: reason.trim(),
      }),
    onSuccess: (adj) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({
        queryKey: ["product-adjustments", product.id],
      });
      showSuccess(
        `${product.sku} stock updated: ${adj.previous_quantity} → ${adj.new_quantity}.`
      );
      onClose();
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      showError("Reason is required for manual stock adjustments.");
      return;
    }
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">
            Adjust Stock · {product.sku}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-medium text-slate-900">{product.name}</p>
            <p className="mt-1 text-xs text-slate-500">
              Current Stock: <strong>{product.stock_quantity}</strong> →
              Projected:{" "}
              <strong
                className={projected < 0 ? "text-rose-600" : "text-emerald-700"}
              >
                {projected}
              </strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Change Quantity (+ to add, - to remove) *
            </label>
            <input
              required
              type="number"
              step="1"
              value={changeQty}
              onChange={(e) => setChangeQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Reason *
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Cycle count correction or damaged stock"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || projected < 0}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {mutation.isPending ? "Applying..." : "Apply Adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StockHistoryModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const historyQuery = useQuery({
    queryKey: ["product-adjustments", product.id],
    queryFn: () => fetchProductAdjustments(product.id),
  });

  const rows = historyQuery.data?.results ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">
            Stock Adjustment Log · {product.sku}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 max-h-96 overflow-y-auto">
          {historyQuery.isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No manual stock adjustments recorded yet for this product.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-3 py-2">Change</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((adj) => (
                  <tr key={adj.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {new Date(adj.changed_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">
                      {adj.changed_by_username}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-semibold ${
                        adj.change_quantity >= 0
                          ? "text-emerald-700"
                          : "text-rose-600"
                      }`}
                    >
                      {adj.change_quantity >= 0
                        ? `+${adj.change_quantity}`
                        : adj.change_quantity}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                      {adj.previous_quantity} → {adj.new_quantity}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{adj.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
