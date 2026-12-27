import Link from "next/link";
import { Flame } from "lucide-react";
import { maxDiscount } from "@/lib/catalog";
import { fetchCategories, fetchProducts } from "@/lib/db/catalog";
import { HeroSlider } from "@/components/store/hero-slider";
import { TrustBadges } from "@/components/store/trust-badges";
import { FlashSale, ProductGrid, SectionHeading } from "@/components/store/sections";
import { CategoryIcon } from "@/components/store/category-icon";

export const revalidate = 60;

export default async function HomePage() {
  const [cats, allProducts] = await Promise.all([fetchCategories(), fetchProducts()]);
  const featured = allProducts.filter((p) => p.is_featured);
  const flash = [...allProducts].sort((a, b) => maxDiscount(b) - maxDiscount(a)).slice(0, 8);

  return (
    <div className="relative overflow-x-clip">
      {/* Layered light-to-dark hero backdrop with faded dot-grid flanks and soft blue-indigo glow */}
      <div aria-hidden="true" className="storefront-hero-backdrop pointer-events-none absolute inset-x-0 top-0 h-[560px]" />
      <div aria-hidden="true" className="storefront-hero-dots pointer-events-none absolute inset-x-0 top-0 h-[520px]" />

      <div className="relative mx-auto max-w-7xl space-y-12 px-4 py-6 lg:px-6">
        <HeroSlider products={allProducts} />
        <TrustBadges />

        <section aria-label="Danh mục nhanh">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {cats.map((c) => (
              <Link
                key={c.id}
                href={`/danh-muc/${c.slug}`}
                className="group flex flex-col items-center gap-2.5 rounded-2xl border bg-card p-4 text-center shadow-card transition-transform duration-200 hover:-translate-y-0.5 hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="grid size-12 place-items-center rounded-xl bg-brand-soft text-brand group-hover:bg-brand group-hover:text-brand-foreground">
                  <CategoryIcon name={c.icon} className="size-6" />
                </span>
                <span className="text-xs font-semibold sm:text-sm">{c.name}</span>
              </Link>
            ))}
          </div>
        </section>

        <FlashSale products={flash} />

        <section>
          <SectionHeading title="Sản phẩm bán chạy" icon={<Flame className="size-6 text-hot" />} />
          <ProductGrid products={featured.slice(0, 8)} />
        </section>

        {cats.map((c) => {
          const items = allProducts.filter((p) => p.category_id === c.id);
          if (items.length === 0) return null;
          return (
            <section key={c.id}>
              <SectionHeading title={c.name} href={`/danh-muc/${c.slug}`} />
              <ProductGrid products={items.slice(0, 4)} />
            </section>
          );
        })}
      </div>
    </div>
  );
}
