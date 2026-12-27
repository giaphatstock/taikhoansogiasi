"use client";

import { useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { Product } from "@/types/catalog";
import { maxDiscount, minVariant } from "@/lib/catalog";
import { ProductCard } from "./product-card";

type SortMode = "default" | "price_asc" | "discount_desc";

export function CategoryFilterGrid({ products }: { products: Product[] }) {
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<SortMode>("default");

  const filtered = useMemo(() => {
    const base = inStockOnly
      ? products.filter((p) => p.variants.some((v) => v.stock_status !== "out_of_stock"))
      : products;
    if (sort === "price_asc") {
      return [...base].sort((a, b) => minVariant(a).sale_price - minVariant(b).sale_price);
    }
    if (sort === "discount_desc") {
      return [...base].sort((a, b) => maxDiscount(b) - maxDiscount(a));
    }
    return base;
  }, [products, inStockOnly, sort]);

  return (
    <div className="space-y-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card"
        role="region"
        aria-label="Bộ lọc sản phẩm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <SlidersHorizontal className="size-3.5" aria-hidden /> Lọc:
          </span>
          <button
            type="button"
            aria-pressed={!inStockOnly}
            onClick={() => setInStockOnly(false)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              !inStockOnly ? "bg-brand text-brand-foreground" : "bg-muted text-foreground hover:opacity-80"
            }`}
          >
            Tất cả ({products.length})
          </button>
          <button
            type="button"
            aria-pressed={inStockOnly}
            onClick={() => setInStockOnly(true)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              inStockOnly ? "bg-brand text-brand-foreground" : "bg-muted text-foreground hover:opacity-80"
            }`}
          >
            Còn hàng
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          Sắp xếp:
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="h-8 rounded-lg border bg-background px-2.5 text-xs font-medium text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="default">Mặc định</option>
            <option value="price_asc">Giá thấp đến cao</option>
            <option value="discount_desc">Giảm giá nhiều nhất</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div role="status" className="rounded-2xl border bg-card px-6 py-12 text-center">
          <p className="font-semibold text-foreground">Không có sản phẩm phù hợp với bộ lọc</p>
          <p className="mt-1 text-sm text-muted-foreground">Thử bỏ lọc “Còn hàng” để xem toàn bộ danh mục.</p>
          <button
            type="button"
            onClick={() => {
              setInStockOnly(false);
              setSort("default");
            }}
            className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground transition-opacity duration-150 hover:opacity-90"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
