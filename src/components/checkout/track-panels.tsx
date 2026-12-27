import Link from "next/link";
import { memo } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { formatVND } from "@/lib/format";
import { SITE } from "@/lib/site";
import { ORDER_STATUS_META, type Order } from "@/types/order";

export const TrackOrderResult = memo(function TrackOrderResult({ order }: { order: Order }) {
  return (
    <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <p className="text-xs text-muted-foreground">Mã Ticket</p>
          <p className="font-mono text-xl font-extrabold text-brand">{order.ticket_code}</p>
        </div>
        <span className={`rounded-full px-3.5 py-1 text-xs font-bold ${ORDER_STATUS_META[order.status].cls}`}>
          {ORDER_STATUS_META[order.status].label}
        </span>
      </div>
      <ul className="divide-y py-2">
        {(order.items ?? []).map((item) => (
          <li key={item.id} className="flex justify-between gap-4 py-2.5 text-sm">
            <span>
              <strong>{item.product_name_snapshot}</strong> — {item.variant_name_snapshot} × {item.quantity}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {formatVND(Number(item.unit_price) * item.quantity)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t pt-4">
        <span className="text-sm font-semibold">Tổng tiền</span>
        <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(order.total_amount)}</span>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link
          href={`/don-hang/${encodeURIComponent(order.ticket_code)}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {order.status === "pending_payment" ? "Mở mã VietQR thanh toán" : "Xem chi tiết Ticket"}{" "}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <a
          href={SITE.zaloUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MessageCircle className="size-4 text-[#0068FF]" aria-hidden /> Hỗ trợ Zalo {SITE.zaloPhone}
        </a>
      </div>
    </div>
  );
});

export const TrackOrderHistory = memo(function TrackOrderHistory({ orders }: { orders: Order[] | null }) {
  return (
    <section className="min-h-[260px] space-y-4" aria-label="Lịch sử đơn hàng của bạn">
      <h2 className="text-xl font-extrabold tracking-tight">Lịch sử đơn hàng của bạn</h2>
      {orders === null ? (
        <div className="space-y-3" role="status" aria-busy="true" aria-label="Đang tải lịch sử đơn hàng">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-[74px] rounded-2xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">Bạn chưa có đơn hàng nào.</p>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <Link
              key={o.id}
              href={`/don-hang/${encodeURIComponent(o.ticket_code)}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-card transition-transform duration-150 hover:-translate-y-0.5 hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
  );
});
