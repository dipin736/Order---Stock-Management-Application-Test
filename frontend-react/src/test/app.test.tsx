import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as client from "../api/client";
import * as endpoints from "../api/endpoints";
import { AppLayout } from "../components/AppLayout";
import { OrderBuilderModal } from "../components/OrderBuilderModal";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../context/ToastContext";
import { OrderDetailPage } from "../pages/OrderDetailPage";
import { ProductsPage } from "../pages/ProductsPage";
import type { Order, Product, UserProfile } from "../types/api";

vi.mock("../api/endpoints", async () => {
  const actual = await vi.importActual<typeof import("../api/endpoints")>(
    "../api/endpoints"
  );
  return {
    ...actual,
    fetchMeApi: vi.fn(),
    fetchProducts: vi.fn(),
    fetchProductCategories: vi.fn(),
    fetchCustomers: vi.fn(),
    fetchOrder: vi.fn(),
    fetchOrderHistory: vi.fn(),
    confirmOrder: vi.fn(),
  };
});

function renderWithProviders(
  ui: React.ReactElement,
  initialEntries: string[] = ["/products"]
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const sampleProducts: Product[] = [
  {
    id: 1,
    name: "Industrial Scanner",
    sku: "EL-100",
    description: "2D Scanner",
    category: "Electronics",
    unit_price: "89.50",
    stock_quantity: 20,
    reorder_level: 5,
    is_active: true,
    is_low_stock: false,
    created_at: "2026-12-04T10:00:00Z",
    updated_at: "2026-12-04T10:00:00Z",
  },
  {
    id: 2,
    name: "Shipping Boxes",
    sku: "PK-201",
    description: "25-pack",
    category: "Packaging",
    unit_price: "42.00",
    stock_quantity: 4,
    reorder_level: 10,
    is_active: true,
    is_low_stock: true,
    created_at: "2026-12-04T10:00:00Z",
    updated_at: "2026-12-04T10:00:00Z",
  },
];

describe("OpsDesk Frontend Role Controls, Order Builder & Error Alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.setStoredTokens("fake-access", "fake-refresh", true);
    vi.mocked(endpoints.fetchProductCategories).mockResolvedValue([
      "Electronics",
      "Packaging",
    ]);
    vi.mocked(endpoints.fetchProducts).mockResolvedValue({
      count: 2,
      next: null,
      previous: null,
      results: sampleProducts,
    });
  });

  it("hides Customers nav and Add Product for Inventory Manager, while showing Adjust", async () => {
    const invUser: UserProfile = {
      id: 4,
      username: "inventory1",
      email: "inv@wholesale.local",
      first_name: "Ian",
      last_name: "Inventory",
      role: "Inventory Manager",
      groups: ["Inventory Manager"],
    };
    vi.mocked(endpoints.fetchMeApi).mockResolvedValue(invUser);

    renderWithProviders(
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route path="products" element={<ProductsPage />} />
        </Route>
      </Routes>,
      ["/products"]
    );

    await waitFor(() => {
      expect(screen.getByText("Industrial Scanner")).toBeInTheDocument();
    });

    expect(screen.queryByRole("link", { name: "Customers" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add Product/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Adjust" })).toHaveLength(2);
  });

  it("shows Customers nav and Add Product for Admin", async () => {
    const adminUser: UserProfile = {
      id: 1,
      username: "admin",
      email: "admin@wholesale.local",
      first_name: "Alex",
      last_name: "Admin",
      role: "Admin",
      groups: ["Admin"],
    };
    vi.mocked(endpoints.fetchMeApi).mockResolvedValue(adminUser);

    renderWithProviders(
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route path="products" element={<ProductsPage />} />
        </Route>
      </Routes>,
      ["/products"]
    );

    await waitFor(() => {
      expect(screen.getByText("Industrial Scanner")).toBeInTheDocument();
    });

    expect(screen.getByRole("link", { name: "Customers" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add Product/i })).toBeInTheDocument();
  });

  it("scopes Sales User product filters to Active Only and hides Inactive option and admin/stock actions", async () => {
    const salesUser: UserProfile = {
      id: 2,
      username: "sales1",
      email: "sales1@wholesale.local",
      first_name: "Sam",
      last_name: "Sales",
      role: "Sales User",
      groups: ["Sales User"],
    };
    vi.mocked(endpoints.fetchMeApi).mockResolvedValue(salesUser);

    renderWithProviders(
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route path="products" element={<ProductsPage />} />
        </Route>
      </Routes>,
      ["/products"]
    );

    await waitFor(() => {
      expect(screen.getByText("Industrial Scanner")).toBeInTheDocument();
    });

    expect(endpoints.fetchProducts).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: "true" })
    );
    expect(screen.getByRole("option", { name: "Active Only" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Inactive" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add Product/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adjust" })).not.toBeInTheDocument();
  });

  it("calculates line totals and order total live in OrderBuilderModal", async () => {
    const user = userEvent.setup();
    vi.mocked(endpoints.fetchMeApi).mockResolvedValue({
      id: 2,
      username: "sales1",
      email: "sales1@wholesale.local",
      first_name: "Sam",
      last_name: "Sales",
      role: "Sales User",
      groups: ["Sales User"],
    });
    vi.mocked(endpoints.fetchCustomers).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 10,
          name: "Northstar Retail",
          email: "buyer@northstar.com",
          phone: "555-0100",
          billing_address: "410 Commerce Ave",
          is_active: true,
          created_at: "2026-12-04T10:00:00Z",
        },
      ],
    });

    renderWithProviders(
      <OrderBuilderModal onClose={vi.fn()} />
    );

    await screen.findByRole("option", { name: /EL-100/ });

    await user.selectOptions(screen.getByLabelText("Line 1 product"), "1");
    await user.clear(screen.getByLabelText("Line 1 quantity"));
    await user.type(screen.getByLabelText("Line 1 quantity"), "2");

    // 2 * 89.50 = 179.00
    expect(screen.getAllByText("$179.00").length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole("button", { name: /Add Item/i }));
    await user.selectOptions(screen.getByLabelText("Line 2 product"), "2");
    await user.clear(screen.getByLabelText("Line 2 quantity"));
    await user.type(screen.getByLabelText("Line 2 quantity"), "3");

    // 179.00 + (3 * 42.00 = 126.00) = 305.00
    expect(screen.getByText("$305.00")).toBeInTheDocument();
  });

  it("enforces lifecycle button states and renders structured insufficient_stock error details", async () => {
    const user = userEvent.setup();
    vi.mocked(endpoints.fetchMeApi).mockResolvedValue({
      id: 2,
      username: "sales1",
      email: "sales1@wholesale.local",
      first_name: "Sam",
      last_name: "Sales",
      role: "Sales User",
      groups: ["Sales User"],
    });

    const draftOrder: Order = {
      id: 7,
      order_number: "ORD-2026-000007",
      customer: 10,
      customer_name: "Northstar Retail",
      customer_email: "buyer@northstar.com",
      order_date: "2026-12-04",
      status: "DRAFT",
      total_amount: "179.00",
      created_by: 2,
      created_by_username: "sales1",
      created_at: "2026-12-04T10:00:00Z",
      updated_at: "2026-12-04T10:00:00Z",
      items: [
        {
          id: 1,
          product: 1,
          product_sku: "EL-100",
          product_name: "Industrial Scanner",
          quantity: 15,
          unit_price: "89.50",
          line_total: "1342.50",
        },
      ],
    };

    vi.mocked(endpoints.fetchOrder).mockResolvedValue(draftOrder);
    vi.mocked(endpoints.fetchOrderHistory).mockResolvedValue([
      {
        id: 1,
        order: 7,
        action: "created",
        from_status: null,
        to_status: "DRAFT",
        performed_by: 2,
        performed_by_username: "sales1",
        performed_at: "2026-12-04T10:00:00Z",
      },
    ]);

    const axiosLikeError = {
      isAxiosError: true,
      message: "Request failed with status code 409",
      response: {
        status: 409,
        data: {
          code: "insufficient_stock",
          message: "Not enough stock to confirm the order.",
          details: [{ product: "EL-100", requested: 15, available: 10 }],
        },
      },
    };
    vi.mocked(endpoints.confirmOrder).mockRejectedValue(axiosLikeError);

    renderWithProviders(
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      ["/orders/7"]
    );

    await waitFor(() => {
      expect(screen.getByText("#ORD-2026-000007")).toBeInTheDocument();
    });

    const confirmBtn = screen.getByRole("button", { name: /Confirm Order/i });
    const shipBtn = screen.getByRole("button", { name: /Mark Shipped/i });
    const deliverBtn = screen.getByRole("button", { name: /Mark Delivered/i });
    const cancelBtn = screen.getByRole("button", { name: /Cancel Order/i });

    expect(confirmBtn).toBeEnabled();
    expect(cancelBtn).toBeEnabled();
    expect(shipBtn).toBeDisabled();
    expect(deliverBtn).toBeDisabled();

    await user.click(confirmBtn);

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Insufficient Stock")).toBeInTheDocument();
    expect(
      within(alert).getByText("Not enough stock to confirm the order.")
    ).toBeInTheDocument();
    expect(within(alert).getByText("EL-100")).toBeInTheDocument();
    expect(within(alert).getByText("15")).toBeInTheDocument();
    expect(within(alert).getByText("10")).toBeInTheDocument();
  });
});
