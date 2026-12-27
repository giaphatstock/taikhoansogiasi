import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import { fetchCategories, fetchProductBySlug, fetchProductsByCategory } from "@/lib/db/catalog";
import { ProductThumb } from "@/components/store/product-thumb";
import { VariantPicker } from "@/components/store/variant-picker";
import { ProductGrid, SectionHeading } from "@/components/store/sections";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await fetchProductBySlug((await params).slug);
  if (!p) return { title: "Sản phẩm" };
  return {
    title: p.name,
    description: p.short_description,
    openGraph: {
      title: p.name,
      description: p.short_description,
      images: p.thumbnail_url ? [{ url: p.thumbnail_url, alt: p.name }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await fetchProductBySlug((await params).slug);
  if (!product) notFound();
  const [cats, sameCategory] = await Promise.all([
    fetchCategories(),
    product.category_id ? fetchProductsByCategory(product.category_id) : Promise.resolve([]),
  ]);
  const cat = cats.find((c) => c.id === product.category_id);
  const related = sameCategory.filter((p) => p.id !== product.id).slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <nav className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
          Trang chủ
        </Link>
        {cat && (
          <>
            <span aria-hidden="true">/</span>
            <Link href={`/danh-muc/${cat.slug}`} className="hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
              {cat.name}
            </Link>
          </>
        )}
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-foreground">
          {product.name}
        </span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
        <div className="lg:sticky lg:top-40 lg:self-start">
          <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-b from-muted/60 via-card to-muted/40 p-8 shadow-card sm:p-12 lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-2xl bg-card/85 shadow-sm ring-1 ring-inset ring-border/60 sm:inset-6"
            />
            <ProductThumb
              name={product.name}
              seed={product.slug}
              imageUrl={product.thumbnail_url}
              priority
              fit={product.thumbnail_url ? "contain" : "cover"}
              sizes="(max-width: 768px) 80vw, 38vw"
              className={
                product.thumbnail_url
                  ? "relative z-10 size-full max-h-[68%] max-w-[68%]"
                  : "relative z-10 size-full rounded-2xl text-5xl"
              }
            />
          </div>
        </div>
        <div>
          {product.badge && <span className="mb-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">{product.badge}</span>}
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{product.name}</h1>
          <p className="mt-2 text-muted-foreground">{product.short_description}</p>
          <div className="mt-6">
            <VariantPicker product={product} />
          </div>
        </div>
      </div>

      <section className="mt-12 rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <h2 className="mb-4 text-xl font-bold">Mô tả chi tiết</h2>
        <div className="space-y-3 text-[15px] leading-7 text-foreground/85 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-semibold">
          <Markdown>{product.description}</Markdown>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-14">
          <SectionHeading title="Sản phẩm liên quan" />
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
