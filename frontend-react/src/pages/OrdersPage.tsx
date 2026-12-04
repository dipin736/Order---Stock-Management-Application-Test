import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { parseApiError } from "../api/client";
import {
  cancelOrder,
  confirmOrder,
  deliverOrder,
  fetchCustomers,
  fetchOrders,
  fetchProducts,
  shipOrder,
} from "../api/endpoints";
import { OrderBuilderModal } from "../components/OrderBuilderModal";
import { TableSkeleton } from "../components/Skeletons";
import { OrderStatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { Order, OrderStatus } from "../types/api";

const STATUS_TABS: Array<{ label: string; value: "" | OrderStatus }> = [
  { label: "All", value: "" },
  { label: "Draft", value: "DRAFT" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Shipped", value: "SHIPPED" },
  { label: "Delivered", value: "DELIVERED" },
  { label: "Cancelled", value: "CANCELLED" },
];

export function OrdersPage() {
  const {
    canCreateOrders,
    canConfirmOrder,
    canCancelOrder,
    canShipOrders,
    canDeliverOrders,
    canManageCustomers,
  } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [statusTab, setStatusTab] = useState<"" | OrderStatus>("");
  const [search, setSearch] = useState("");
  const [customerFilter, setCustomerFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [showBuilder, setShowBuilder] = useState(false);

  const queryParams = useMemo(() => {
    const params: Record<string, string | number> = { page };
    if (statusTab) params.status = statusTab;
    if (search.trim()) params.search = search.trim();
    if (customerFilter) params.customer = customerFilter;
    if (productFilter) params.product = productFilter;
    if (dateFrom) params.order_date_from = dateFrom;
    if (dateTo) params.order_date_to = dateTo;
    return params;
  }, [page, statusTab, search, customerFilter, productFilter, dateFrom, dateTo]);

  const ordersQuery = useQuery({
    queryKey: ["orders", queryParams],
    queryFn: () => fetchOrders(queryParams),
  });

  const customersQuery = useQuery({
    queryKey: ["customers", { page_size: 100 }],
    queryFn: () => fetchCustomers({ page_size: 100 }),
    enabled: canManageCustomers,
  });

  const productsQuery = useQuery({
    queryKey: ["products", { page_size: 100 }],
    queryFn: () => fetchProducts({ page_size: 100 }),
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      orderId,
      action,
    }: {
      orderId: number;
      action: "confirm" | "ship" | "deliver" | "cancel";
    }) => {
      if (action === "confirm") return confirmOrder(orderId);
      if (action === "ship") return shipOrder(orderId);
      if (action === "deliver") return deliverOrder(orderId);
      return cancelOrder(orderId);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      showSuccess(`Order ${updated.order_number} is now ${updated.status}.`);
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const orders = ordersQuery.data?.results ?? [];
  const totalCount = ordersQuery.data?.count ?? 0;

  const hasFilters = Boolean(
    statusTab || search || customerFilter || productFilter || dateFrom || dateTo
  );

  const renderRowActions = (order: Order) => {
    const pending = actionMutation.isPending;
    return (
      <div className="inline-flex items-center justify-end gap-1.5">
        {canConfirmOrder(order) && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              actionMutation.mutate({ orderId: order.id, action: "confirm" })
            }
            className="rounded-md bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Confirm
          </button>
        )}
        {order.status === "CONFIRMED" && canShipOrders && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              actionMutation.mutate({ orderId: order.id, action: "ship" })
            }
            className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Ship
          </button>
        )}
        {order.status === "SHIPPED" && canDeliverOrders && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              actionMutation.mutate({ orderId: order.id, action: "deliver" })
            }
            className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            Deliver
          </button>
        )}
        {canCancelOrder(order) && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              actionMutation.mutate({ orderId: order.id, action: "cancel" })
            }
            className="rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <Link
          to={`/orders/${order.id}`}
          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          Details
        </Link>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Order Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create sales orders and manage fulfillment transitions: confirm,
            cancel, ship, or mark delivered.
          </p>
        </div>
        {canCreateOrders && (
          <button
            type="button"
            onClick={() => setShowBuilder(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Create Order
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        {/* Status pill tabs + search */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => {
              const active = statusTab === tab.value;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search order #, customer, email..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>
        </div>

        {/* Combined filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3 text-xs">
          {canManageCustomers && (
            <select
              aria-label="Filter by customer"
              value={customerFilter}
              onChange={(e) => {
                setCustomerFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700"
            >
              <option value="">All Customers</option>
              {(customersQuery.data?.results ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by product"
            value={productFilter}
            onChange={(e) => {
              setProductFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700"
          >
            <option value="">All Products</option>
            {(productsQuery.data?.results ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-slate-500">
            From:
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700"
            />
          </label>

          <label className="flex items-center gap-1.5 text-slate-500">
            To:
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700"
            />
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusTab("");
                setSearch("");
                setCustomerFilter("");
                setProductFilter("");
                setDateFrom("");
                setDateTo("");
                setPage(1);
              }}
              className="ml-auto font-semibold text-brand-700 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {ordersQuery.isLoading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : orders.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No orders match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Items</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Fulfillment Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold">
                      <Link
                        to={`/orders/${order.id}`}
                        className="text-brand-700 hover:underline"
                      >
                        #{order.order_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.customer_email}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                      {order.order_date}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right text-slate-700">
                      {order.items.reduce((s, i) => s + i.quantity, 0)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold text-slate-900">
                      ${Number(order.total_amount).toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      {renderRowActions(order)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {orders.length} of {totalCount} orders (Page {page})
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!ordersQuery.data?.previous}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!ordersQuery.data?.next}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {showBuilder && (
        <OrderBuilderModal onClose={() => setShowBuilder(false)} />
      )}
    </div>
  );
}
