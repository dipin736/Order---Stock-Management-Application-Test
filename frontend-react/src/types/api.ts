export type UserRole = "Admin" | "Sales User" | "Inventory Manager";

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole | null;
  groups: string[];
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: UserProfile;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  description: string;
  category: string;
  unit_price: string;
  stock_quantity: number;
  reorder_level: number;
  is_active: boolean;
  is_low_stock: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductPayload {
  name: string;
  sku: string;
  description?: string;
  category: string;
  unit_price: string;
  stock_quantity: number;
  reorder_level: number;
  is_active?: boolean;
}

export interface StockAdjustment {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  previous_quantity: number;
  change_quantity: number;
  new_quantity: number;
  reason: string;
  changed_by: number;
  changed_by_username: string;
  changed_at: string;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string;
  billing_address: string;
  is_active: boolean;
  created_at: string;
}

export interface CustomerPayload {
  name: string;
  email: string;
  phone?: string;
  billing_address?: string;
  is_active?: boolean;
}

export type OrderStatus =
  | "DRAFT"
  | "CONFIRMED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItem {
  id: number;
  product: number;
  product_sku: string;
  product_name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
}

export interface Order {
  id: number;
  order_number: string;
  customer: number;
  customer_name: string;
  customer_email: string;
  order_date: string;
  status: OrderStatus;
  total_amount: string;
  created_by: number;
  created_by_username: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface OrderWriteItem {
  product: number;
  quantity: number;
}

export interface OrderWritePayload {
  customer: number;
  order_date?: string;
  items: OrderWriteItem[];
}

export interface OrderHistoryEntry {
  id: number;
  order: number;
  action: "created" | "confirmed" | "shipped" | "delivered" | "cancelled";
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  performed_by: number;
  performed_by_username: string;
  performed_at: string;
}

export interface InsufficientStockDetail {
  product: string;
  requested: number;
  available: number;
}

export interface ParsedApiError {
  code: string;
  message: string;
  details?: InsufficientStockDetail[] | Record<string, unknown> | unknown;
  status?: number;
}
