export type OrderStatus = "pending_payment" | "paid_processing" | "completed" | "cancelled" | "refunded";

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  unit_price: number;
  quantity: number;
}

export interface Order {
  id: string;
  ticket_code: string;
  user_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  total_amount: number;
  status: OrderStatus;
  payment_method: string;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; cls: string }> = {
  pending_payment: { label: "Chờ thanh toán", cls: "bg-amber-100 text-amber-800" },
  paid_processing: { label: "Đã CK — Đang xử lý", cls: "bg-blue-100 text-blue-800" },
  completed: { label: "Đã hoàn thành", cls: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Đã hủy", cls: "bg-zinc-200 text-zinc-700" },
  refunded: { label: "Đã hoàn tiền", cls: "bg-rose-100 text-rose-800" },
};
