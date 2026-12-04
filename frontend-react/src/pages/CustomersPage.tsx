import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, UserCheck, UserX, Users, X } from "lucide-react";
import { parseApiError } from "../api/client";
import {
  createCustomer,
  deactivateCustomer,
  fetchCustomers,
  updateCustomer,
} from "../api/endpoints";
import { TableSkeleton } from "../components/Skeletons";
import { ActiveStatusBadge } from "../components/StatusBadge";
import { useToast } from "../context/ToastContext";
import type { Customer, CustomerPayload } from "../types/api";

export function CustomersPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const queryParams = useMemo(() => {
    const params: Record<string, string | number> = { page };
    if (search.trim()) params.search = search.trim();
    if (statusFilter === "active") params.is_active = "true";
    if (statusFilter === "inactive") params.is_active = "false";
    return params;
  }, [page, search, statusFilter]);

  const customersQuery = useQuery({
    queryKey: ["customers", queryParams],
    queryFn: () => fetchCustomers(queryParams),
  });

  const toggleMutation = useMutation({
    mutationFn: async (customer: Customer) => {
      if (customer.is_active) {
        await deactivateCustomer(customer.id);
        return false;
      }
      await updateCustomer(customer.id, { is_active: true });
      return true;
    },
    onSuccess: (reactivated, customer) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      showSuccess(
        reactivated
          ? `Customer ${customer.name} reactivated.`
          : `Customer ${customer.name} deactivated.`
      );
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const customers = customersQuery.data?.results ?? [];
  const totalCount = customersQuery.data?.count ?? 0;
  const activeCount = customers.filter((c) => c.is_active).length;
  const inactiveCount = customers.filter((c) => !c.is_active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Customer Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Add wholesale accounts, update billing contact details, or
            deactivate profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Customers
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-slate-900">
              {totalCount}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active (Page)
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-emerald-700">
              {activeCount}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <UserCheck className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Inactive (Page)
            </span>
            <p className="mt-1.5 text-3xl font-bold tabular-nums text-slate-700">
              {inactiveCount}
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <UserX className="h-6 w-6" />
          </div>
        </div>
      </div>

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
              placeholder="Search by name, email, or phone..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>

          <select
            aria-label="Filter customer status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(
                e.target.value as "all" | "active" | "inactive"
              );
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
          >
            <option value="all">All Accounts</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        {customersQuery.isLoading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : customers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No customers found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Billing Address</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => {
                  const initials = customer.name
                    .split(" ")
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase();
                  return (
                    <tr key={customer.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                            {initials}
                          </div>
                          <span className="font-medium text-slate-900">
                            {customer.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="text-slate-800">{customer.email}</p>
                        {customer.phone && (
                          <p className="text-xs text-slate-500">
                            {customer.phone}
                          </p>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-5 py-3.5 text-slate-600">
                        {customer.billing_address || "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <ActiveStatusBadge isActive={customer.is_active} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCustomer(customer)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={toggleMutation.isPending}
                            onClick={() => toggleMutation.mutate(customer)}
                            className={`rounded-md px-2 py-1 text-xs font-medium ${
                              customer.is_active
                                ? "text-rose-600 hover:bg-rose-50"
                                : "text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {customer.is_active ? "Deactivate" : "Reactivate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          <span>
            Showing {customers.length} of {totalCount} customers (Page {page})
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!customersQuery.data?.previous}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!customersQuery.data?.next}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {(showCreateModal || editingCustomer) && (
        <CustomerFormModal
          customer={editingCustomer}
          onClose={() => {
            setShowCreateModal(false);
            setEditingCustomer(null);
          }}
        />
      )}
    </div>
  );
}

function CustomerFormModal({
  customer,
  onClose,
}: {
  customer: Customer | null;
  onClose: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [billingAddress, setBillingAddress] = useState(
    customer?.billing_address ?? ""
  );
  const [isActive, setIsActive] = useState(customer?.is_active ?? true);

  const mutation = useMutation({
    mutationFn: (payload: CustomerPayload) =>
      customer
        ? updateCustomer(customer.id, payload)
        : createCustomer(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      showSuccess(
        customer
          ? `Updated customer ${saved.name}.`
          : `Created customer ${saved.name}.`
      );
      onClose();
    },
    onError: (err) => showError(parseApiError(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      billing_address: billingAddress.trim(),
      is_active: isActive,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">
            {customer ? `Edit ${customer.name}` : "Add New Customer"}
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
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Company / Customer Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Email Address *
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Phone
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Billing Address
            </label>
            <textarea
              rows={2}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {customer && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              Account is active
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
              {mutation.isPending ? "Saving..." : "Save Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
