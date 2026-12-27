import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import type { Product } from "@/types/catalog";
import { ProductCard } from "./product-card";
import { Countdown } from "./countdown";

export function SectionHeading({ title, href, icon }: { title: string; href?: string; icon?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 className="flex items-center gap-2.5 text-xl font-bold tracking-tight sm:text-2xl">
        {icon}
        {title}
      </h2>
      {href && (
        <Link href={href} className="group inline-flex items-center gap-1 text-sm font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
          Xem tất cả <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}

export function FlashSale({ products }: { products: Product[] }) {
  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[oklch(0.48_0.19_28)] to-[oklch(0.55_0.18_38)] p-4 shadow-card sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-white sm:text-2xl">
          <Zap className="size-6 fill-current" aria-hidden /> FLASH SALE
        </h2>
        <div className="flex items-center gap-3 text-sm font-medium text-white">
          Kết thúc sau <Countdown />
        </div>
      </div>
      <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {products.map((p) => (
          <div key={p.id} className="w-[200px] shrink-0 snap-start sm:w-[240px]">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
