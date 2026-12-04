import { apiClient } from "./client";
import type {
  Customer,
  CustomerPayload,
  LoginResponse,
  Order,
  OrderHistoryEntry,
  OrderWritePayload,
  PaginatedResponse,
  Product,
  ProductPayload,
  StockAdjustment,
  UserProfile,
} from "../types/api";

export async function loginApi(
  username: string,
  password: string
): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>("/api/auth/login/", {
    username,
    password,
  });
  return data;
}

export async function fetchMeApi(): Promise<UserProfile> {
  const { data } = await apiClient.get<UserProfile>("/api/auth/me/");
  return data;
}

export interface ProductQueryParams {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: string;
  category?: string;
  low_stock?: string;
}

export async function fetchProducts(
  params: ProductQueryParams = {}
): Promise<PaginatedResponse<Product>> {
  const { data } = await apiClient.get<PaginatedResponse<Product>>(
    "/api/products/",
    { params }
  );
  return data;
}

export async function fetchProductCategories(): Promise<string[]> {
  const { data } = await apiClient.get<string[]>("/api/products/categories/");
  return data;
}

export async function createProduct(payload: ProductPayload): Promise<Product> {
  const { data } = await apiClient.post<Product>("/api/products/", payload);
  return data;
}

export async function updateProduct(
  id: number,
  payload: Partial<ProductPayload>
): Promise<Product> {
  const { data } = await apiClient.patch<Product>(
    `/api/products/${id}/`,
    payload
  );
  return data;
}

export async function deactivateProduct(id: number): Promise<Product> {
  const { data } = await apiClient.post<Product>(
    `/api/products/${id}/deactivate/`
  );
  return data;
}

export async function adjustProductStock(
  id: number,
  payload: { change_quantity: number; reason: string }
): Promise<StockAdjustment> {
  const { data } = await apiClient.post<StockAdjustment>(
    `/api/products/${id}/adjust-stock/`,
    payload
  );
  return data;
}

export async function fetchProductAdjustments(
  id: number,
  page = 1
): Promise<PaginatedResponse<StockAdjustment>> {
  const { data } = await apiClient.get<PaginatedResponse<StockAdjustment>>(
    `/api/products/${id}/adjustments/`,
    { params: { page } }
  );
  return data;
}

export interface CustomerQueryParams {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: string;
}

export async function fetchCustomers(
  params: CustomerQueryParams = {}
): Promise<PaginatedResponse<Customer>> {
  const { data } = await apiClient.get<PaginatedResponse<Customer>>(
    "/api/customers/",
    { params }
  );
  return data;
}

export async function createCustomer(
  payload: CustomerPayload
): Promise<Customer> {
  const { data } = await apiClient.post<Customer>("/api/customers/", payload);
  return data;
}

export async function updateCustomer(
  id: number,
  payload: Partial<CustomerPayload>
): Promise<Customer> {
  const { data } = await apiClient.patch<Customer>(
    `/api/customers/${id}/`,
    payload
  );
  return data;
}

export async function deactivateCustomer(id: number): Promise<void> {
  await apiClient.delete(`/api/customers/${id}/`);
}

export interface OrderQueryParams {
  page?: number;
  page_size?: number;
  search?: string;
  status?: string;
  customer?: string;
  product?: string;
  order_date_from?: string;
  order_date_to?: string;
}

export async function fetchOrders(
  params: OrderQueryParams = {}
): Promise<PaginatedResponse<Order>> {
  const { data } = await apiClient.get<PaginatedResponse<Order>>(
    "/api/orders/",
    { params }
  );
  return data;
}

export async function fetchOrder(id: number | string): Promise<Order> {
  const { data } = await apiClient.get<Order>(`/api/orders/${id}/`);
  return data;
}

export async function createOrder(payload: OrderWritePayload): Promise<Order> {
  const { data } = await apiClient.post<Order>("/api/orders/", payload);
  return data;
}

export async function updateOrder(
  id: number,
  payload: Partial<OrderWritePayload>
): Promise<Order> {
  const { data } = await apiClient.patch<Order>(`/api/orders/${id}/`, payload);
  return data;
}

export async function confirmOrder(id: number): Promise<Order> {
  const { data } = await apiClient.post<Order>(`/api/orders/${id}/confirm/`);
  return data;
}

export async function shipOrder(id: number): Promise<Order> {
  const { data } = await apiClient.post<Order>(`/api/orders/${id}/ship/`);
  return data;
}

export async function deliverOrder(id: number): Promise<Order> {
  const { data } = await apiClient.post<Order>(`/api/orders/${id}/deliver/`);
  return data;
}

export async function cancelOrder(id: number): Promise<Order> {
  const { data } = await apiClient.post<Order>(`/api/orders/${id}/cancel/`);
  return data;
}

export async function fetchOrderHistory(
  id: number | string
): Promise<OrderHistoryEntry[]> {
  const { data } = await apiClient.get<OrderHistoryEntry[]>(
    `/api/orders/${id}/history/`
  );
  return data;
}
