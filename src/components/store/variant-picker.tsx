"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ShieldCheck, ShoppingCart, Zap } from "lucide-react";
import type { Product } from "@/types/catalog";
import { useCart } from "@/components/cart/cart-provider";
import { discountPercent, formatVND } from "@/lib/format";

const stockLabel = {
  in_stock: { text: "Còn hàng", cls: "text-success" },
  low_stock: { text: "Sắp hết", cls: "text-amber-600" },
  out_of_stock: { text: "Hết hàng", cls: "text-hot" },
} as const;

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

  const line = {
    variantId: v.id,
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    variantName: v.name,
    unitPrice: v.sale_price,
    originalPrice: v.original_price,
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-brand-soft p-5">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <span className="text-3xl font-extrabold text-brand tabular-nums sm:text-4xl">{formatVND(v.sale_price)}</span>
          {pct > 0 && (
            <>
              <span className="pb-1 text-base text-muted-foreground line-through tabular-nums">{formatVND(v.original_price)}</span>
              <span className="mb-1 rounded-full bg-hot px-2.5 py-0.5 text-xs font-bold text-white">-{pct}%</span>
            </>
          )}
        </div>
        {saved > 0 && <p className="mt-1 text-sm text-success">Bạn tiết kiệm {formatVND(saved)}</p>}
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold">Chọn gói</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {product.variants.map((x) => {
            const active = x.id === selectedId;
            const disabled = x.stock_status === "out_of_stock";
            const p = discountPercent(x.original_price, x.sale_price);
            return (
              <button
                key={x.id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => setSelectedId(x.id)}
                className={`relative rounded-xl border-2 p-3.5 text-left transition duration-200 ${
                  active ? "border-brand bg-brand-soft shadow-card" : "border-border bg-card hover:border-brand/50"
                } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
              >
                {active && <Check className="absolute right-3 top-3 size-4 text-brand" />}
                <p className="pr-6 text-sm font-semibold">{x.name}</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="font-bold text-brand tabular-nums">{formatVND(x.sale_price)}</span>
                  {p > 0 && <span className="text-xs text-hot">-{p}%</span>}
                </p>
                <p className={`mt-1 text-xs font-medium ${stockLabel[x.stock_status].cls}`}>{stockLabel[x.stock_status].text}</p>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold">Số lượng</span>
        <div className="inline-flex items-center rounded-xl border bg-card">
          <button aria-label="Giảm" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3.5 py-2 text-lg transition hover:bg-muted">−</button>
          <span className="w-10 text-center font-semibold tabular-nums">{qty}</span>
          <button aria-label="Tăng" onClick={() => setQty((q) => Math.min(99, q + 1))} className="px-3.5 py-2 text-lg transition hover:bg-muted">+</button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          disabled={soldOut}
          onClick={() => add(line, qty)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-brand bg-card py-3.5 font-semibold text-brand transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShoppingCart className="size-5" /> Thêm vào giỏ
        </button>
        <button
          disabled={soldOut}
          onClick={() => {
            add(line, qty, false);
            router.push("/checkout");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-brand-foreground shadow-card transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Zap className="size-5" /> Mua ngay
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-xl border bg-card p-4 text-sm">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" />
        <div>
          <p className="font-semibold">Chính sách bảo hành</p>
          <p className="text-muted-foreground">{v.warranty_policy}</p>
        </div>
      </div>
    </div>
  );
}
