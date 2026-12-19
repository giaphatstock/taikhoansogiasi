"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Search } from "lucide-react";
import { formatVND } from "@/lib/format";
import { ORDER_STATUS_META, type Order, type OrderStatus } from "@/types/order";

const STATUSES: OrderStatus[] = ["pending_payment", "paid_processing", "completed", "cancelled", "refunded"];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/orders?${params.toString()}`);
    const data = (await res.json()) as { orders?: Order[] };
    const list = data.orders ?? [];
    setOrders(list);
    setNotes(Object.fromEntries(list.map((o) => [o.id, o.admin_note ?? ""])));
    setLoading(false);
  }, [statusFilter, q]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  async function updateOrder(id: string, patch: { status?: OrderStatus; admin_note?: string }) {
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      setToast("Đã cập nhật đơn hàng.");
      setTimeout(() => setToast(null), 2000);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Ticket Đơn hàng</h1>
        <p className="text-sm text-muted-foreground">Kiểm tra thanh toán, đổi trạng thái và ghi chú nội bộ cho từng Ticket.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm mã Ticket, email, tên khách..."
            className="h-10 w-full rounded-xl border bg-card pl-10 pr-4 text-sm outline-none focus:border-brand"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border bg-card px-3 text-sm font-medium outline-none focus:border-brand"
        >
          <option value="all">Tất cả trạng thái</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_META[s].label}</option>
          ))}
        </select>
      </div>

      {toast && <p className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700">{toast}</p>}

      {loading ? (
        <div className="skeleton h-64 rounded-2xl" />
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border bg-card p-10 text-center text-sm text-muted-foreground">Không có đơn hàng nào khớp bộ lọc.</div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o.id} className="rounded-3xl border bg-card p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-base font-extrabold text-brand">{o.ticket_code}</span>
                    <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${ORDER_STATUS_META[o.status].cls}`}>
                      {ORDER_STATUS_META[o.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {o.customer_name} • {o.customer_email} {o.customer_phone ? `• ${o.customer_phone}` : ""} •{" "}
                    {new Date(o.created_at).toLocaleString("vi-VN")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(o.total_amount)}</span>
                  <select
                    value={o.status}
                    onChange={(e) => void updateOrder(o.id, { status: e.target.value as OrderStatus })}
                    className="h-9 rounded-xl border bg-background px-2.5 text-xs font-semibold outline-none focus:border-brand"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{ORDER_STATUS_META[s].label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <ul className="divide-y py-2 text-sm">
                {(o.items ?? []).map((item) => (
                  <li key={item.id} className="flex justify-between py-1.5">
                    <span>
                      <strong>{item.product_name_snapshot}</strong> — {item.variant_name_snapshot} × {item.quantity}
                    </span>
                    <span className="font-semibold tabular-nums">{formatVND(item.unit_price * item.quantity)}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex gap-2 border-t pt-3">
                <input
                  value={notes[o.id] ?? ""}
                  onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })}
                  placeholder="Ghi chú nội bộ (VD: Đã gửi tài khoản qua email lúc 20:15)..."
                  className="h-9 flex-1 rounded-xl border bg-background px-3 text-xs outline-none focus:border-brand"
                />
                <button
                  onClick={() => void updateOrder(o.id, { admin_note: notes[o.id] ?? "" })}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:bg-muted"
                >
                  <Save className="size-3.5" /> Lưu ghi chú
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
