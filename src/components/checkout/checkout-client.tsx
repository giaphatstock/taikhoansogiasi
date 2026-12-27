"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Gift, Loader2, ShieldCheck, ShoppingBag, Tag, X } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { useAuth } from "@/components/auth/auth-provider";
import { formatVND } from "@/lib/format";
import { SITE } from "@/lib/site";
import { ProductThumb } from "@/components/store/product-thumb";
import { getOrCreateDeviceId, readStoredRefCode } from "@/components/store/ref-capture";
import { collectClientFingerprint } from "@/lib/client-fingerprint";

const inputCls =
  "mt-1.5 h-12 w-full rounded-xl border bg-background px-4 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

interface CouponState {
  status: "idle" | "checking" | "valid" | "invalid";
  code: string;
  discountAmount: number;
  finalTotal: number | null;
  cappedByBasePrice: boolean;
  error: string | null;
}

const EMPTY_COUPON: CouponState = {
  status: "idle",
  code: "",
  discountAmount: 0,
  finalTotal: null,
  cappedByBasePrice: false,
  error: null,
};

export function CheckoutClient() {
  const router = useRouter();
  const { lines, total, clear } = useCart();
  const { user, profile } = useAuth();

  const [nameInput, setNameInput] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [couponState, setCouponState] = useState<CouponState>(EMPTY_COUPON);
  const [refInput, setRefInput] = useState(() => (typeof window !== "undefined" ? readStoredRefCode() : ""));
  const [refState, setRefState] = useState<{
    status: "idle" | "checking" | "valid" | "invalid";
    code: string;
    referrerName: string;
    error: string | null;
  }>({ status: "idle", code: "", referrerName: "", error: null });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = nameInput ?? profile?.full_name ?? "";
  const email = emailInput ?? user?.email ?? "";

  const itemsPayload = useMemo(
    () => lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
    [lines],
  );

  // Auto-validate coupon as soon as user enters 5 characters (no button click needed)
  useEffect(() => {
    const clean = couponInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 5) return;

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setCouponState((prev) => ({ ...prev, status: "checking", code: clean, error: null }));
      try {
        const res = await fetch("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: clean, email, items: itemsPayload }),
          signal: ctrl.signal,
        });
        const data = (await res.json()) as {
          valid?: boolean;
          code?: string;
          discount_amount?: number;
          final_total?: number;
          capped_by_base_price?: boolean;
          error?: string;
        };
        if (data.valid && data.code) {
          setCouponState({
            status: "valid",
            code: data.code,
            discountAmount: Number(data.discount_amount) || 0,
            finalTotal: typeof data.final_total === "number" ? data.final_total : null,
            cappedByBasePrice: Boolean(data.capped_by_base_price),
            error: null,
          });
        } else {
          setCouponState({
            status: "invalid",
            code: clean,
            discountAmount: 0,
            finalTotal: null,
            cappedByBasePrice: false,
            error: data.error ?? "Mã giảm giá không hợp lệ.",
          });
        }
      } catch {
        /* aborted or transient network error */
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [couponInput, email, itemsPayload]);

  // Auto-validate referral code once 6 characters are entered
  useEffect(() => {
    const clean = refInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 5) return;

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setRefState((prev) => ({ ...prev, status: "checking", code: clean, error: null }));
      try {
        const fp = await collectClientFingerprint();
        const res = await fetch("/api/affiliate/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: clean, email, phone, device_id: fp.device_id || getOrCreateDeviceId(), fp }),
          signal: ctrl.signal,
        });
        const data = (await res.json()) as { valid?: boolean; code?: string; referrer_name?: string; error?: string };
        if (data.valid && data.code) {
          setRefState({ status: "valid", code: data.code, referrerName: data.referrer_name ?? "", error: null });
        } else {
          setRefState({ status: "invalid", code: clean, referrerName: "", error: data.error ?? "Mã giới thiệu không hợp lệ." });
        }
      } catch {
        /* aborted */
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [refInput, email, phone]);

  const appliedDiscount = couponState.status === "valid" ? couponState.discountAmount : 0;
  const payableTotal =
    couponState.status === "valid" && couponState.finalTotal !== null
      ? couponState.finalTotal
      : Math.max(0, total - appliedDiscount);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-brand-soft text-brand">
          <ShoppingBag className="size-8" />
        </div>
        <h1 className="mt-5 text-2xl font-extrabold">Giỏ hàng đang trống</h1>
        <p className="mt-2 text-sm text-muted-foreground">Hãy chọn sản phẩm trước khi tiến hành thanh toán.</p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90"
        >
          <ArrowLeft className="size-4" /> Quay lại trang chủ
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fp = await collectClientFingerprint();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name,
          customer_email: email,
          customer_phone: phone,
          coupon_code: couponState.status === "valid" ? couponState.code : undefined,
          referral_code: refState.status === "valid" ? refState.code : undefined,
          device_id: fp.device_id || getOrCreateDeviceId(),
          fp,
          items: itemsPayload,
        }),
      });
      const data = (await res.json()) as { ticket_code?: string; payUrl?: string | null; error?: string };
      if (!res.ok || !data.ticket_code) {
        setError(data.error ?? "Không thể tạo đơn hàng. Vui lòng thử lại.");
        setSubmitting(false);
        return;
      }
      clear();
      if (data.payUrl) {
        window.location.assign(data.payUrl);
        return;
      }
      router.push(`/don-hang/${encodeURIComponent(data.ticket_code)}`);
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6">
      <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-brand">
        <ArrowLeft className="size-4" /> Tiếp tục mua sắm
      </Link>
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">Thanh toán đơn hàng</h1>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border bg-card p-6 shadow-card sm:p-8">
          <div>
            <h2 className="text-lg font-bold">Thông tin nhận tài khoản</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Thông tin tài khoản số và trạng thái xử lý Ticket sẽ được gửi về email này.
            </p>
          </div>

          <label className="block text-sm font-medium">
            Họ và tên <span className="text-hot">*</span>
            <input
              required
              value={name}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Nguyễn Văn A"
              className={inputCls}
            />
          </label>

          <label className="block text-sm font-medium">
            Email nhận tài khoản <span className="text-hot">*</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="email@cua-ban.com"
              className={inputCls}
            />
          </label>

          <label className="block text-sm font-medium">
            Số điện thoại / Zalo <span className="text-xs text-muted-foreground">(tùy chọn, hỗ trợ nhanh hơn)</span>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09xxxxxxxx"
              className={inputCls}
            />
          </label>

          <div className="rounded-2xl border bg-brand-soft/60 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand">
              <CheckCircle2 className="size-4" /> Phương thức thanh toán: Chuyển khoản VietQR 24/7
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sau khi bấm xác nhận, hệ thống sẽ tạo mã Ticket và hiển thị mã QR ngân hàng kèm số tiền chính xác.
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-hot/10 px-4 py-3 text-sm font-medium text-hot">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            Xác nhận đặt hàng — {formatVND(payableTotal)}
          </button>
        </form>

        <aside className="h-fit space-y-5 rounded-3xl border bg-card p-6 shadow-card">
          <h2 className="text-lg font-bold">Đơn hàng của bạn ({lines.length} mục)</h2>
          <ul className="divide-y">
            {lines.map((l) => (
              <li key={l.variantId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                {l.thumbnailUrl ? (
                  <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-card p-1.5 ring-1 ring-inset ring-border/70">
                    <ProductThumb
                      name={l.productName}
                      seed={l.productSlug}
                      imageUrl={l.thumbnailUrl}
                      fit="contain"
                      sizes="56px"
                      className="size-full"
                    />
                  </span>
                ) : (
                  <ProductThumb name={l.productName} seed={l.productSlug} className="size-14 shrink-0 rounded-xl" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{l.productName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {l.variantName} × {l.quantity}
                  </p>
                </div>
                <span className="text-sm font-bold text-brand tabular-nums">{formatVND(l.unitPrice * l.quantity)}</span>
              </li>
            ))}
          </ul>

          {/* Auto-apply coupon input (no button click needed) */}
          <div className="space-y-1.5 border-t pt-4">
            <label className="block text-xs font-semibold text-foreground" htmlFor="checkout-coupon">
              Mã giảm giá <span className="font-normal text-muted-foreground">(nếu có — nhập đủ 5 ký tự tự động giảm)</span>
            </label>
            <div className="relative">
              <Tag className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="checkout-coupon"
                value={couponInput}
                maxLength={5}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                  setCouponInput(next);
                  if (next.length < 5) setCouponState(EMPTY_COUPON);
                }}
                placeholder="VD: A7K9P"
                autoComplete="off"
                className="h-11 w-full rounded-xl border bg-background pl-10 pr-10 font-mono text-sm font-bold uppercase tracking-widest outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              />
              {couponState.status === "checking" && (
                <Loader2 className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
              )}
              {couponInput && couponState.status !== "checking" && (
                <button
                  type="button"
                  aria-label="Xóa mã giảm giá"
                  onClick={() => {
                    setCouponInput("");
                    setCouponState(EMPTY_COUPON);
                  }}
                  className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>

            {couponState.status === "valid" && (
              <p className="text-xs font-medium text-success">
                ✓ Đã áp dụng mã <strong className="font-mono">{couponState.code}</strong> — giảm{" "}
                <strong className="tabular-nums">{formatVND(appliedDiscount)}</strong>
                {couponState.cappedByBasePrice && " (đã áp mức giảm tối đa về giá gốc)"}
              </p>
            )}
            {couponState.status === "invalid" && couponState.error && (
              <p role="alert" className="text-xs font-medium text-hot">
                {couponState.error}
              </p>
            )}
          </div>

          {/* Referral code input (optional, auto-filled from ?ref= link) */}
          <div className="space-y-1.5 border-t pt-4">
            <label className="block text-xs font-semibold text-foreground" htmlFor="checkout-ref">
              Mã giới thiệu <span className="font-normal text-muted-foreground">(nếu có — ủng hộ người giới thiệu bạn)</span>
            </label>
            <div className="relative">
              <Gift className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                id="checkout-ref"
                value={refInput}
                maxLength={8}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                  setRefInput(next);
                  if (next.length < 5) setRefState({ status: "idle", code: "", referrerName: "", error: null });
                }}
                placeholder="VD: RF7K9P"
                autoComplete="off"
                className="h-11 w-full rounded-xl border bg-background pl-10 pr-10 font-mono text-sm font-bold uppercase tracking-widest outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              />
              {refState.status === "checking" && (
                <Loader2 className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
              )}
              {refInput && refState.status !== "checking" && (
                <button
                  type="button"
                  aria-label="Xóa mã giới thiệu"
                  onClick={() => {
                    setRefInput("");
                    setRefState({ status: "idle", code: "", referrerName: "", error: null });
                  }}
                  className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            {refState.status === "valid" && (
              <p className="text-xs font-medium text-success">
                ✓ Mã giới thiệu hợp lệ{refState.referrerName ? ` — từ ${refState.referrerName}` : ""}
              </p>
            )}
            {refState.status === "invalid" && refState.error && (
              <p role="alert" className="text-xs font-medium text-hot">
                {refState.error}
              </p>
            )}
          </div>

          <div className="space-y-2 border-t pt-4">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Tạm tính</span>
              <span className="tabular-nums">{formatVND(total)}</span>
            </div>
            {appliedDiscount > 0 && (
              <div className="flex justify-between text-sm font-medium text-success">
                <span>Giảm giá ({couponState.code})</span>
                <span className="tabular-nums">- {formatVND(appliedDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-extrabold">
              <span>Tổng thanh toán</span>
              <span className="text-brand tabular-nums">{formatVND(payableTotal)}</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-muted/60 p-3.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            <span>Cam kết xử lý đơn hàng trong vòng 24 giờ, hỗ trợ bảo hành và hoàn tiền qua Zalo {SITE.zaloPhone}.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
