export type Role = "CUSTOMER" | "VENDOR" | "DELIVERY" | "ADMIN";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("wearminutes-token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? body?.detail ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export interface Product {
  id: number;
  title: string;
  fabric?: string;
  color?: string;
  price: number;
  stockQuantity: number;
  imageUrl: string;
  shopId?: number;
}

export interface Shop {
  id: number;
  vendorId: number;
  shopName: string;
  ownerName: string;
  address: string;
  city: string;
  latitude?: number;
  longitude?: number;
}

export interface Order {
  id: number;
  totalAmount: number;
  productSubtotal: number;
  deliveryFee: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMode: string;
  deliveryAddress: string;
  createdAt: string;
}

export interface OrderLineItem {
  productId: number;
  title: string;
  fabric: string | null;
  color: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
}

export interface CustomerOrderDetails {
  order: Order;
  items: OrderLineItem[];
  deliveryStatus: string | null;
}

export interface Checkout {
  order: Order;
  razorpayKeyId: string;
  razorpayOrderId: string;
  amountInPaise: number;
  currency: string;
}

export interface VendorOrder {
  order: Order;
  deliveryStatus: string | null;
}

export interface Task {
  id: number;
  orderId: number;
  deliveryPersonId: number | null;
  status: string;
}

export interface Tracking {
  orderId: number;
  orderStatus: string;
  deliveryStatus: string | null;
  deliveryPartnerName: string | null;
  deliveryPartnerLatitude: number | null;
  deliveryPartnerLongitude: number | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
}

export interface PageResponse<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface Wallet {
  balance: number;
  transactions: Array<{ id: number; orderId: number; amount: number; entryType: string; createdAt: string }>;
}

export async function login(role: Role, email: string, password: string) {
  const base = role === "CUSTOMER" ? "customer" : role.toLowerCase();
  return api<{ token: string; role: Role; userId: string }>(`/api/${base}/users/login`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function register(role: Role, form: Record<string, string>) {
  const base = role === "CUSTOMER" ? "customer" : role.toLowerCase();
  return api<unknown>(`/api/${base}/users/register`, {
    method: "POST",
    body: JSON.stringify(form),
  });
}

export function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}
