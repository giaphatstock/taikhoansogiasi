"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, MessageCircle, PackageSearch } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { formatVND } from "@/lib/format";
import { SITE } from "@/lib/site";
import { ORDER_STATUS_META, type Order } from "@/types/order";

export function TrackClient() {
  const { user } = useAuth();
  const [ticketCode, setTicketCode] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Order | null>(null);
  const [myOrders, setMyOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/orders/my")
      .then((r) => r.json())
      .then((d: { orders?: Order[] }) => {
        if (active) setMyOrders(d.orders ?? []);
      })
      .catch(() => {
        if (active) setMyOrders([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_code: ticketCode, email }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? "Không tìm thấy đơn hàng.");
      } else {
        setResult(data.order);
      }
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-10 px-4 py-12">
      <div className="mx-auto max-w-lg rounded-3xl border bg-card p-7 shadow-card sm:p-9">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <PackageSearch className="size-7" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Tra cứu đơn hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhập mã Ticket và email đã dùng khi đặt hàng.</p>
        <form onSubmit={handleLookup} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Mã Ticket
            <input
              required
              value={ticketCode}
              onChange={(e) => setTicketCode(e.target.value)}
              placeholder="TK-20261219-XXXX"
              className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 font-mono uppercase outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@cua-ban.com"
              className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
          </label>
          {error && <p className="rounded-xl bg-hot/10 px-3.5 py-2.5 text-sm text-hot">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition hover:opacity-90 disabled:opacity-60"
          >
            {loading && <Loader2 className="size-4 animate-spin" />} Tra cứu
          </button>
        </form>
      </div>

      {result && (
        <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div>
              <p className="text-xs text-muted-foreground">Mã Ticket</p>
              <p className="font-mono text-xl font-extrabold text-brand">{result.ticket_code}</p>
            </div>
            <span className={`rounded-full px-3.5 py-1 text-xs font-bold ${ORDER_STATUS_META[result.status].cls}`}>
              {ORDER_STATUS_META[result.status].label}
            </span>
          </div>
          <ul className="divide-y py-2">
            {(result.items ?? []).map((item) => (
              <li key={item.id} className="flex justify-between py-2.5 text-sm">
                <span>
                  <strong>{item.product_name_snapshot}</strong> — {item.variant_name_snapshot} × {item.quantity}
                </span>
                <span className="font-semibold tabular-nums">{formatVND(Number(item.unit_price) * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t pt-4">
            <span className="text-sm font-semibold">Tổng tiền</span>
            <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(result.total_amount)}</span>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={`/don-hang/${encodeURIComponent(result.ticket_code)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground"
            >
              {result.status === "pending_payment" ? "Mở mã VietQR thanh toán" : "Xem chi tiết Ticket"}{" "}
              <ArrowRight className="size-4" />
            </Link>
            <a
              href={SITE.zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-muted"
            >
              <MessageCircle className="size-4 text-[#0068FF]" /> Hỗ trợ Zalo {SITE.zaloPhone}
            </a>
          </div>
        </div>
      )}

      {user && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold tracking-tight">Lịch sử đơn hàng của bạn</h2>
          {myOrders === null ? (
            <div className="skeleton h-28 rounded-2xl" />
          ) : myOrders.length === 0 ? (
            <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">Bạn chưa có đơn hàng nào.</p>
          ) : (
            <div className="space-y-3">
              {myOrders.map((o) => (
                <Link
                  key={o.id}
                  href={`/don-hang/${encodeURIComponent(o.ticket_code)}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-card transition hover:border-brand/50"
                >
                  <div>
                    <p className="font-mono text-sm font-bold text-brand">{o.ticket_code}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(o.created_at).toLocaleString("vi-VN")} • {(o.items ?? []).length} sản phẩm
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold tabular-nums">{formatVND(o.total_amount)}</span>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${ORDER_STATUS_META[o.status].cls}`}>
                      {ORDER_STATUS_META[o.status].label}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
