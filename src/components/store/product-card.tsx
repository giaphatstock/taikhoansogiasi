import Link from "next/link";
import { Flame } from "lucide-react";
import type { Product } from "@/types/catalog";
import { discountPercent, formatVND } from "@/lib/format";
import { minVariant } from "@/lib/catalog";
import { ProductThumb } from "./product-thumb";

const badgeStyle: Record<string, string> = {
  Hot: "bg-hot text-white",
  "Bán chạy": "bg-amber-500 text-white",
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
      className="group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-card-hover active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <ProductThumb
          name={product.name}
          seed={product.slug}
          imageUrl={product.thumbnail_url}
          className={`size-full transition duration-500 group-hover:scale-105 ${soldOut ? "grayscale" : ""}`}
        />
        {product.badge && (
          <span className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${badgeStyle[product.badge] ?? "bg-foreground text-background"}`}>
            {product.badge === "Hot" && <Flame className="size-3" />} {product.badge}
          </span>
        )}
        {pct > 0 && (
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2 py-1 text-[11px] font-bold text-hot shadow-sm">-{pct}%</span>
        )}
        {soldOut && (
          <span className="absolute inset-0 grid place-items-center bg-foreground/55 text-sm font-semibold text-white">Tạm hết hàng</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-1 font-semibold leading-snug transition-colors group-hover:text-brand">{product.name}</h3>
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
