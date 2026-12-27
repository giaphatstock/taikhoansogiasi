import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchCategoryBySlug, fetchProductsByCategory } from "@/lib/db/catalog";
import { CategoryFilterGrid } from "@/components/store/category-filter-grid";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cat = await fetchCategoryBySlug((await params).slug);
  return { title: cat?.name ?? "Danh mục" };
}

export default async function CategoryPage({ params }: Props) {
  const cat = await fetchCategoryBySlug((await params).slug);
  if (!cat) notFound();
  const items = await fetchProductsByCategory(cat.id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <nav className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
          Trang chủ
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-foreground">
          {cat.name}
        </span>
      </nav>
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight sm:text-3xl">{cat.name}</h1>
      {items.length ? (
        <CategoryFilterGrid products={items} />
      ) : (
        <div className="rounded-2xl border bg-card p-8 text-center">
          <p className="font-medium text-foreground">Chưa có sản phẩm trong danh mục này.</p>
          <Link href="/" className="mt-4 inline-flex rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground">
            Quay về trang chủ
          </Link>
        </div>
      )}
    </div>
  );
}
