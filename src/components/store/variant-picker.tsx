"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ShieldAlert, ShieldCheck, ShoppingCart, Zap } from "lucide-react";
import type { Product, StockStatus } from "@/types/catalog";
import { useCart } from "@/components/cart/cart-provider";
import { discountPercent, formatVND } from "@/lib/format";
import { parseWarranty } from "@/lib/warranty";

const stockBadge: Record<StockStatus, { text: string; cls: string }> = {
  in_stock: {
    text: "Còn hàng",
    cls: "bg-success/10 text-success",
  },
  low_stock: {
    text: "Sắp hết",
    cls: "bg-amber-700/10 text-amber-700",
  },
  out_of_stock: {
    text: "Hết hàng",
    cls: "bg-hot/10 text-hot",
  },
};

export function VariantPicker({ product }: { product: Product }) {
  const router = useRouter();
  const { add } = useCart();
  const firstAvailable = product.variants.find((v) => v.stock_status !== "out_of_stock") ?? product.variants[0];
  const [selectedId, setSelectedId] = useState(firstAvailable.id);
  const [qty, setQty] = useState(1);

  const v = product.variants.find((x) => x.id === selectedId) ?? firstAvailable;
  const pct = discountPercent(v.original_price, v.sale_price);
  const saved = v.original_price - v.sale_price;
  const soldOut = v.stock_status === "out_of_stock";
  const activeWarranty = parseWarranty(v.warranty_policy);

  const line = {
    variantId: v.id,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    variantName: v.name,
    unitPrice: v.sale_price,
    originalPrice: v.original_price,
    thumbnailUrl: product.thumbnail_url,
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-brand/15 bg-brand-soft/80 p-5">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <span className="text-3xl font-extrabold text-brand tabular-nums sm:text-4xl">{formatVND(v.sale_price)}</span>
          {pct > 0 && (
            <>
              <span className="pb-1 text-base text-muted-foreground line-through tabular-nums">{formatVND(v.original_price)}</span>
              <span className="mb-1 rounded-full bg-hot px-2.5 py-0.5 text-xs font-bold text-white">-{pct}%</span>
            </>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {saved > 0 && <p className="font-medium text-success">Bạn tiết kiệm {formatVND(saved)}</p>}
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${stockBadge[v.stock_status].cls}`}>
            {stockBadge[v.stock_status].text}
          </span>
        </div>
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-foreground">Chọn gói</legend>
        <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Các gói sản phẩm">
          {product.variants.map((x) => {
            const active = x.id === selectedId;
            const disabled = x.stock_status === "out_of_stock";
            const p = discountPercent(x.original_price, x.sale_price);
            const badge = stockBadge[x.stock_status];
            const w = parseWarranty(x.warranty_policy);

            return (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => setSelectedId(x.id)}
                className={`relative flex flex-col justify-between rounded-xl border-2 p-3.5 text-left transition-[transform,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  active
                    ? "border-brand bg-brand-soft/85 shadow-card ring-1 ring-brand/15"
                    : disabled
                      ? "cursor-not-allowed border-border/80 bg-muted/45"
                      : "border-border bg-card hover:border-brand/50 active:scale-[0.99]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-sm font-semibold leading-snug ${disabled ? "text-foreground/75" : "text-foreground"}`}>
                    {x.name}
                  </p>
                  {active ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-foreground">
                      <Check className="size-3" aria-hidden /> Đang chọn
                    </span>
                  ) : (
                    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                      {badge.text}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className={`text-base font-bold tabular-nums ${disabled ? "text-foreground/75" : "text-brand"}`}>
                    {formatVND(x.sale_price)}
                  </span>
                  {p > 0 && (
                    <span className={`text-xs font-semibold tabular-nums ${disabled ? "text-muted-foreground" : "text-hot"}`}>
                      -{p}%
                    </span>
                  )}
                </div>

                <p
                  className={`mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                    w.hasWarranty
                      ? disabled
                        ? "text-muted-foreground"
                        : "text-success"
                      : "text-muted-foreground"
                  }`}
                >
                  {w.hasWarranty ? (
                    <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
                  ) : (
                    <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
                  )}
                  <span className="truncate">{w.duration}</span>
                </p>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-foreground" id="qty-label">
          Số lượng
        </span>
        <div className="inline-flex items-center rounded-xl border bg-card" role="group" aria-labelledby="qty-label">
          <button
            type="button"
            aria-label="Giảm số lượng"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="grid size-10 place-items-center rounded-l-xl text-lg transition-opacity duration-150 hover:bg-muted active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            −
          </button>
          <span className="w-10 text-center font-semibold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            aria-label="Tăng số lượng"
            onClick={() => setQty((q) => Math.min(99, q + 1))}
            className="grid size-10 place-items-center rounded-r-xl text-lg transition-opacity duration-150 hover:bg-muted active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            +
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={soldOut}
          onClick={() => add(line, qty)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-brand bg-card py-3.5 font-semibold text-brand transition-[transform,opacity] duration-150 hover:bg-brand-soft active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShoppingCart className="size-5" aria-hidden /> Thêm vào giỏ
        </button>
        <button
          type="button"
          disabled={soldOut}
          onClick={() => {
            add(line, qty, false);
            router.push("/checkout");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-brand-foreground shadow-card transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Zap className="size-5" aria-hidden /> Mua ngay
        </button>
      </div>

      {activeWarranty.hasWarranty ? (
        <div className="flex items-start gap-3 rounded-xl border border-success/25 bg-card p-4 text-sm">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-foreground">Chính sách bảo hành</p>
              <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
                {activeWarranty.duration}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">{activeWarranty.policy}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <p className="font-semibold text-foreground">Gói không áp dụng bảo hành</p>
            {activeWarranty.policy && (
              <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{activeWarranty.policy}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
