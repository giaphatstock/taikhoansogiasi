import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCategories, getCategoryBySlug, getProductsByCategory } from "@/lib/catalog";
import { ProductGrid } from "@/components/store/sections";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getCategories().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cat = getCategoryBySlug((await params).slug);
  return { title: cat?.name ?? "Danh mục" };
}

export default async function CategoryPage({ params }: Props) {
  const cat = getCategoryBySlug((await params).slug);
  if (!cat) notFound();
  const items = getProductsByCategory(cat.id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <nav className="mb-4 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-brand">Trang chủ</Link> / <span className="text-foreground">{cat.name}</span>
      </nav>
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">{cat.name}</h1>
      {items.length ? <ProductGrid products={items} /> : <p className="text-muted-foreground">Chưa có sản phẩm trong danh mục này.</p>}
    </div>
  );
}
