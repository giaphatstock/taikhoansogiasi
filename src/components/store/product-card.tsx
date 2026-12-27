import Link from "next/link";
import { Flame } from "lucide-react";
import type { Product } from "@/types/catalog";
import { discountPercent, formatVND } from "@/lib/format";
import { minVariant } from "@/lib/catalog";
import { ProductThumb } from "./product-thumb";

const badgeStyle: Record<string, string> = {
  Hot: "bg-hot text-white",
  "Bán chạy": "bg-amber-700 text-white",
  "Giảm giá": "bg-success text-white",
  Mới: "bg-brand text-brand-foreground",
};

export function ProductCard({ product }: { product: Product }) {
  const v = minVariant(product);
  const pct = discountPercent(v.original_price, v.sale_price);
  const soldOut = product.variants.every((x) => x.stock_status === "out_of_stock");

  return (
    <Link
      href={`/san-pham/${product.slug}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/85 bg-card shadow-card transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-gradient-to-b from-muted/55 via-card to-muted/35 p-3 sm:p-3.5">
        {product.thumbnail_url ? (
          <div className="relative flex size-full items-center justify-center overflow-hidden rounded-xl bg-card p-2.5 shadow-xs ring-1 ring-inset ring-border/65 sm:p-3">
            <ProductThumb
              name={product.name}
              seed={product.slug}
              imageUrl={product.thumbnail_url}
              fit="contain"
              className={`size-full transition-transform duration-200 ${soldOut ? "grayscale opacity-75" : ""}`}
            />
          </div>
        ) : (
          <ProductThumb
            name={product.name}
            seed={product.slug}
            imageUrl={null}
            fit="cover"
            className={`size-full rounded-xl ${soldOut ? "grayscale" : ""}`}
          />
        )}
        {product.badge && (
          <span className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${badgeStyle[product.badge] ?? "bg-foreground text-background"}`}>
            {product.badge === "Hot" && <Flame className="size-3" aria-hidden />} {product.badge}
          </span>
        )}
        {pct > 0 && (
          <span className="absolute right-3 top-3 rounded-full bg-card/95 px-2 py-1 text-[11px] font-bold text-hot shadow-sm ring-1 ring-inset ring-border/70">-{pct}%</span>
        )}
        {soldOut && (
          <span className="absolute inset-0 grid place-items-center bg-foreground/60 text-sm font-semibold text-white">Tạm hết hàng</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 border-t border-border/60 p-4">
        <h3 className="line-clamp-1 font-semibold leading-snug text-foreground group-hover:text-brand">{product.name}</h3>
        <p className="line-clamp-2 min-h-[2.5rem] text-[13px] leading-5 text-muted-foreground">{product.short_description}</p>
        <div className="mt-auto flex items-end justify-between pt-2">
          <div>
            <p className="text-[11px] text-muted-foreground">Chỉ từ</p>
            <p className="text-lg font-bold leading-none text-brand tabular-nums">{formatVND(v.sale_price)}</p>
          </div>
          {pct > 0 && <p className="text-xs text-muted-foreground line-through tabular-nums">{formatVND(v.original_price)}</p>}
        </div>
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="skeleton aspect-[4/3]" />
      <div className="space-y-2 p-4">
        <div className="skeleton h-4 w-2/3 rounded" />
        <div className="skeleton h-3 w-full rounded" />
        <div className="skeleton h-3 w-4/5 rounded" />
        <div className="skeleton mt-4 h-6 w-1/3 rounded" />
      </div>
    </div>
  );
}
