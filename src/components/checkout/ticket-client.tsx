"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, CheckCircle2, Clock, Copy, Loader2, MessageCircle, QrCode, ShieldCheck } from "lucide-react";
import { formatVND } from "@/lib/format";
import { SITE } from "@/lib/site";
import { buildVietQRUrl, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { ORDER_STATUS_META, type Order, type OrderStatus } from "@/types/order";

interface Props {
  initialOrder: Order;
  vietqr: VietQRConfig;
  company: CompanyConfig;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* clipboard unavailable */
        }
      }}
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border bg-card px-2.5 py-1 text-xs font-semibold transition hover:border-brand hover:text-brand"
      aria-label={`Sao chép ${label}`}
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {copied ? "Đã copy" : "Copy"}
    </button>
  );
}

export function TicketClient({ initialOrder, vietqr, company }: Props) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  // Countdown timer
  useEffect(() => {
    if (order.status !== "pending_payment") return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [order.status]);

  // Automatic real-time payment polling (every 3s) — only updates when Pay2S confirms real bank transfer
  useEffect(() => {
    if (order.status !== "pending_payment") return;
    let active = true;
    const check = async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(order.ticket_code)}/status`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { status?: OrderStatus };
        if (active && data.status && data.status !== "pending_payment") {
          setOrder((prev) => ({ ...prev, status: data.status! }));
        }
      } catch {
        /* ignore transient network errors */
      }
    };
    const interval = setInterval(() => void check(), 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [order.status, order.ticket_code]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const statusMeta = ORDER_STATUS_META[order.status];
  // Use hyphen-free transfer content so every Vietnamese bank preserves the exact code for Pay2S matching
  const transferContent = order.ticket_code.replace(/[^A-Za-z0-9]/g, "");
  const qrUrl = buildVietQRUrl(vietqr, order.total_amount, transferContent);
  const zaloUrl = company.zalo_url || SITE.zaloUrl;
  const zaloPhone = company.zalo || SITE.zaloPhone;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-card p-6 shadow-card">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mã Ticket đơn hàng</p>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="font-mono text-2xl font-extrabold tracking-tight text-brand sm:text-3xl">{order.ticket_code}</h1>
            <CopyButton value={order.ticket_code} label="mã ticket" />
          </div>
        </div>
        <span className={`rounded-full px-4 py-1.5 text-sm font-bold ${statusMeta.cls}`}>{statusMeta.label}</span>
      </div>

      {order.status === "pending_payment" ? (
        <div className="grid gap-6 rounded-3xl border bg-card p-6 shadow-card md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:p-8">
          <div className="flex flex-col items-center justify-center rounded-2xl border bg-muted/30 p-5 text-center">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <Clock className="size-3.5" /> Thời gian giữ mã: {mins}:{secs}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              width={260}
              height={260}
              alt={`Mã VietQR thanh toán ${order.ticket_code}`}
              className="w-full max-w-[260px] rounded-2xl border bg-white p-2 shadow-sm"
            />
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <QrCode className="size-3.5" /> Quét mã bằng App Ngân hàng bất kỳ (tự động duyệt qua SePay)
            </p>
          </div>

          <div className="flex flex-col justify-between space-y-5">
            <div>
              <h2 className="text-lg font-bold">Thông tin chuyển khoản tự động</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Chuyển <strong>đúng số tiền</strong> và <strong>đúng nội dung chuyển khoản</strong>. Hệ thống{" "}
                <strong>SePay</strong> sẽ tự động xác nhận ngay khi tiền vào tài khoản (3–10 giây) mà bạn không cần bấm gì thêm.
              </p>

              <dl className="mt-4 divide-y rounded-2xl border bg-muted/20 px-4">
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-muted-foreground">Ngân hàng</dt>
                  <dd className="font-bold">{vietqr.bank_id}</dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-muted-foreground">Chủ tài khoản</dt>
                  <dd className="font-bold">{vietqr.account_name}</dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-muted-foreground">Số tài khoản</dt>
                  <dd className="flex items-center gap-2 font-mono font-bold">
                    {vietqr.account_no}
                    <CopyButton value={vietqr.account_no} label="số tài khoản" />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-muted-foreground">Số tiền</dt>
                  <dd className="flex items-center gap-2 font-bold text-brand tabular-nums">
                    {formatVND(order.total_amount)}
                    <CopyButton value={String(Math.round(order.total_amount))} label="số tiền" />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-3 text-sm">
                  <dt className="text-muted-foreground">Nội dung CK</dt>
                  <dd className="flex items-center gap-2 font-mono font-bold text-hot">
                    {transferContent}
                    <CopyButton value={transferContent} label="nội dung chuyển khoản" />
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2.5 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3.5 text-sm font-semibold text-brand">
                <Loader2 className="size-4 animate-spin" />
                Đang chờ SePay xác nhận giao dịch từ ngân hàng...
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Đã chuyển khoản nhưng sau 5 phút chưa tự động duyệt?{" "}
                <a href={zaloUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">
                  Liên hệ Zalo {zaloPhone}
                </a>
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-brand/30 bg-gradient-to-br from-brand-soft via-card to-card p-6 shadow-card sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-success text-white shadow-sm">
              <CheckCircle2 className="size-6" />
            </span>
            <div className="space-y-3">
              <h2 className="text-xl font-extrabold tracking-tight">Thanh toán đã được xác nhận tự động!</h2>
              <p className="text-sm leading-6 text-foreground/90 sm:text-base">
                Đơn hàng của bạn đã được tạo thành công và sẽ được hệ thống xử lý trong vòng <strong>24 giờ</strong>. Nếu quá
                trình xử lý bị chậm trễ, vui lòng liên hệ Zalo <strong>{zaloPhone}</strong> để được hỗ trợ và hoàn tiền.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0068FF] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
                >
                  <MessageCircle className="size-4" /> Liên hệ Zalo {zaloPhone}
                </a>
                <Link
                  href="/tra-cuu"
                  className="inline-flex items-center gap-2 rounded-xl border bg-card px-5 py-2.5 text-sm font-semibold transition hover:bg-muted"
                >
                  Tra cứu đơn hàng
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-lg font-bold">Chi tiết đơn hàng</h2>
        <div className="mb-4 grid gap-3 rounded-2xl bg-muted/40 p-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Khách hàng</p>
            <p className="font-semibold">{order.customer_name}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Email nhận tài khoản</p>
            <p className="font-semibold">{order.customer_email}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">SĐT / Zalo</p>
            <p className="font-semibold">{order.customer_phone || "—"}</p>
          </div>
        </div>

        <ul className="divide-y">
          {(order.items ?? []).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
              <div>
                <p className="font-semibold">{item.product_name_snapshot}</p>
                <p className="text-xs text-muted-foreground">
                  {item.variant_name_snapshot} × {item.quantity}
                </p>
              </div>
              <span className="font-bold tabular-nums">{formatVND(Number(item.unit_price) * item.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-center justify-between border-t pt-4 text-base font-extrabold">
          <span>Tổng cộng</span>
          <span className="text-xl text-brand tabular-nums">{formatVND(order.total_amount)}</span>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-success" />
          <span>Lưu lại mã Ticket <strong>{order.ticket_code}</strong> để tra cứu bất cứ lúc nào.</span>
        </div>
      </div>
    </div>
  );
}
