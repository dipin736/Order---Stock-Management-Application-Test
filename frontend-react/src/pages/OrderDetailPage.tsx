import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Pencil,
  Truck,
  XCircle,
} from "lucide-react";
import { parseApiError } from "../api/client";
import {
  cancelOrder,
  confirmOrder,
  deliverOrder,
  fetchOrder,
  fetchOrderHistory,
  shipOrder,
} from "../api/endpoints";
import { OrderBuilderModal } from "../components/OrderBuilderModal";
import { DetailSkeleton } from "../components/Skeletons";
import { OrderStatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const {
    canEditDraftOrder,
    canConfirmOrder,
    canCancelOrder,
    canShipOrders,
    canDeliverOrders,
  } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [showEditModal, setShowEditModal] = useState(false);

  const orderQuery = useQuery({
    queryKey: ["order", id],
    queryFn: () => fetchOrder(id!),
    enabled: Boolean(id),
  });

  const historyQuery = useQuery({
    queryKey: ["order-history", id],
    queryFn: () => fetchOrderHistory(id!),
    enabled: Boolean(id),
  });

  const transitionMutation = useMutation({
    mutationFn: async (action: "confirm" | "ship" | "deliver" | "cancel") => {
      const orderId = Number(id);
      if (action === "confirm") return confirmOrder(orderId);
      if (action === "ship") return shipOrder(orderId);
      if (action === "deliver") return deliverOrder(orderId);
      return cancelOrder(orderId);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["order", id], updated);
      queryClient.invalidateQueries({ queryKey: ["order-history", id] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      showSuccess(`Order ${updated.order_number} transitioned to ${updated.status}.`);
    },
    onError: (err) => showError(parseApiError(err)),
  });

  if (orderQuery.isLoading) {
    return <DetailSkeleton />;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-rose-700">
          Could not load order details (you may not have permission or it does not exist).
        </p>
        <Link
          to="/orders"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Link>
      </div>
    );
  }

  const order = orderQuery.data;
  const history = historyQuery.data ?? [];

  const allowConfirm = canConfirmOrder(order);
  const allowShip = order.status === "CONFIRMED" && canShipOrders;
  const allowDeliver = order.status === "SHIPPED" && canDeliverOrders;
  const allowCancel = canCancelOrder(order);
  const allowEdit = canEditDraftOrder(order);

  const totalUnits = order.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Orders
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-slate-900">
              #{order.order_number}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Created {new Date(order.created_at).toLocaleString()} by{" "}
            <span className="font-medium text-slate-700">
              {order.created_by_username}
            </span>
          </p>
        </div>

        {/* Status progression & edit controls */}
        <div className="flex flex-wrap items-center gap-2">
          {allowEdit && (
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Draft
            </button>
          )}

          <button
            type="button"
            disabled={!allowConfirm || transitionMutation.isPending}
            onClick={() => transitionMutation.mutate("confirm")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Confirm Order
          </button>

          <button
            type="button"
            disabled={!allowShip || transitionMutation.isPending}
            onClick={() => transitionMutation.mutate("ship")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Truck className="h-3.5 w-3.5" />
            Mark Shipped
          </button>

          <button
            type="button"
            disabled={!allowDeliver || transitionMutation.isPending}
            onClick={() => transitionMutation.mutate("deliver")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark Delivered
          </button>

          <button
            type="button"
            disabled={!allowCancel || transitionMutation.isPending}
            onClick={() => transitionMutation.mutate("cancel")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
          >
            <XCircle className="h-3.5 w-3.5" />
            Cancel Order
          </button>
        </div>
      </div>

      {/* Visual Lifecycle Stepper */}
      {order.status === "CANCELLED" ? (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm font-semibold text-rose-700">
          <XCircle className="h-4 w-4" />
          Order Cancelled (terminal state — stock restored if previously confirmed)
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
          {(["DRAFT", "CONFIRMED", "SHIPPED", "DELIVERED"] as const).map(
            (step, index) => {
              const orderSteps = ["DRAFT", "CONFIRMED", "SHIPPED", "DELIVERED"];
              const currentIdx = orderSteps.indexOf(order.status);
              const reached = index <= currentIdx;
              const isCurrent = index === currentIdx;
              return (
                <div key={step} className="flex flex-col gap-1.5">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      reached ? "bg-brand-600" : "bg-slate-200"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-bold tracking-wide ${
                      isCurrent
                        ? "text-brand-700"
                        : reached
                        ? "text-slate-700"
                        : "text-slate-400"
                    }`}
                  >
                    {index + 1}. {step}
                  </span>
                </div>
              );
            }
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Summary + Items */}
        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Order Date</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {order.order_date}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Units</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {totalUnits} units across {order.items.length} line(s)
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Order Total</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                ${Number(order.total_amount).toFixed(2)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                Order Items
              </h2>
              <span className="text-xs text-slate-500">
                Prices snapshotted at order creation
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">SKU</th>
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3 text-right">Qty</th>
                    <th className="px-5 py-3 text-right">Unit Price</th>
                    <th className="px-5 py-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-slate-700">
                        {item.product_sku}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {item.product_name}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right text-slate-700">
                        {item.quantity}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right text-slate-700">
                        ${Number(item.unit_price).toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold text-slate-900">
                        ${Number(item.line_total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50">
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-3 text-right text-sm font-semibold text-slate-700"
                    >
                      Total
                    </td>
                    <td className="px-5 py-3 text-right text-base font-bold text-slate-900">
                      ${Number(order.total_amount).toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Customer & Audit Trail */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">
              Customer Details
            </h2>
            <p className="mt-2 text-sm font-semibold text-slate-800">
              {order.customer_name}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {order.customer_email}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Status History
              </h2>
              <span className="text-xs text-slate-400">Audit Trail</span>
            </div>

            {historyQuery.isLoading ? (
              <p className="mt-4 text-xs text-slate-400">Loading history...</p>
            ) : history.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No audit records yet.
              </p>
            ) : (
              <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4">
                {[...history].reverse().map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[21px] top-1 flex h-2.5 w-2.5 rounded-full bg-brand-600 ring-4 ring-white" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-900">
                        {entry.action}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Clock className="h-3 w-3" />
                        {new Date(entry.performed_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {entry.from_status
                        ? `${entry.from_status} → ${entry.to_status}`
                        : `Initialized as ${entry.to_status}`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      By{" "}
                      <span className="font-medium text-slate-700">
                        {entry.performed_by_username}
                      </span>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      {showEditModal && (
        <OrderBuilderModal
          existingOrder={order}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) => {
            queryClient.setQueryData(["order", id], updated);
          }}
        />
      )}
    </div>
  );
}
