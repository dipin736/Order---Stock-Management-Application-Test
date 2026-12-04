import type { OrderStatus } from "../types/api";

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  DRAFT: "bg-amber-50 text-amber-700 ring-amber-200",
  CONFIRMED: "bg-blue-50 text-blue-700 ring-blue-200",
  SHIPPED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  DELIVERED: "bg-green-100 text-green-800 ring-green-300",
  CANCELLED: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${ORDER_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function ProductStatusBadge({
  isActive,
  isLowStock,
}: {
  isActive: boolean;
  isLowStock: boolean;
}) {
  if (!isActive) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        Inactive
      </span>
    );
  }
  if (isLowStock) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
        Low Stock
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
      Active
    </span>
  );
}

export function ActiveStatusBadge({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
      Active
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
      Inactive
    </span>
  );
}
