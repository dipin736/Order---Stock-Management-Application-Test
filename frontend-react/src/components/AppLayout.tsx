import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LogOut,
  Menu,
  Package,
  Shield,
  ShoppingCart,
  Store,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { UserRole } from "../types/api";

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  Admin: "bg-indigo-500/20 text-indigo-200 ring-indigo-400/30",
  "Sales User": "bg-sky-500/20 text-sky-200 ring-sky-400/30",
  "Inventory Manager": "bg-emerald-500/20 text-emerald-200 ring-emerald-400/30",
};

const PAGE_TITLES: Array<{ prefix: string; title: string; subtitle: string }> = [
  {
    prefix: "/products",
    title: "Inventory & Product Catalog",
    subtitle: "SKUs, pricing, stock thresholds & adjustments",
  },
  {
    prefix: "/customers",
    title: "Customer Accounts",
    subtitle: "Wholesale buyers, contacts & billing profiles",
  },
  {
    prefix: "/orders/",
    title: "Order Fulfillment & Audit",
    subtitle: "Lifecycle transitions, line snapshots & history",
  },
  {
    prefix: "/orders",
    title: "Sales & Fulfillment Orders",
    subtitle: "Drafts, stock reservations & shipment tracking",
  },
];

export function AppLayout() {
  const { user, role, logout, canManageCustomers } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const initials =
    user?.first_name || user?.last_name
      ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase()
      : (user?.username?.slice(0, 2) ?? "OP").toUpperCase();

  const displayName =
    user?.first_name || user?.last_name
      ? `${user.first_name} ${user.last_name}`.trim()
      : user?.username ?? "Staff";

  const todayFormatted = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  const pageMeta =
    PAGE_TITLES.find((p) => location.pathname.startsWith(p.prefix)) ??
    PAGE_TITLES[0];

  const navItems = [
    { to: "/products", label: "Products", icon: Package, visible: true },
    {
      to: "/customers",
      label: "Customers",
      icon: Users,
      visible: canManageCustomers,
    },
    { to: "/orders", label: "Orders", icon: ShoppingCart, visible: true },
  ].filter((item) => item.visible);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-indigo-500 text-white shadow-lg shadow-brand-600/30">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">
              OpsDesk
            </p>
            <p className="text-[11px] font-medium text-slate-400">
              Wholesale Operations
            </p>
          </div>
        </div>

        <div className="px-4 pt-5 pb-2">
          <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Workspace
          </p>
        </div>

        <nav className="space-y-1 px-3" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? "bg-brand-600 text-white shadow-md shadow-brand-600/25"
                      : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 bg-slate-950/50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
              role
                ? ROLE_BADGE_STYLES[role]
                : "bg-slate-800 text-slate-300 ring-slate-700"
            }`}
          >
            <Shield className="h-3 w-3" />
            {role ?? "No Role"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-600 text-xs font-bold text-white ring-2 ring-slate-700">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {displayName}
              </p>
              <p className="truncate text-xs text-slate-400">
                @{user?.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-100/80">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 md:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-slate-900 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 shadow-xs backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-bold text-slate-900">
                {pageMeta.title}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
           
            <span className="text-xs font-medium text-slate-500">
              {todayFormatted}
            </span>
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
