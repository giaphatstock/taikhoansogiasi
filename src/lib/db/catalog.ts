import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import {
  getCategories as seedCategories,
  getCategoryBySlug as seedCategoryBySlug,
  getFeatured as seedFeatured,
  getProductBySlug as seedProductBySlug,
  getProducts as seedProducts,
  getProductsByCategory as seedProductsByCategory,
} from "@/lib/catalog";
import { removeDiacritics } from "@/lib/format";
import { applyMarkup, getActivePartner, getProductMarkup } from "@/lib/partner";
import type { Category, Product, ProductVariant } from "@/types/catalog";

interface RawProduct {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  thumbnail_url: string | null;
  badge: string | null;
  is_featured: boolean;
  is_active: boolean;
  product_variants: ProductVariant[] | null;
}

function mapProduct(row: RawProduct): Product {
  const variants = [...(row.product_variants ?? [])]
    .map((v) => ({
      ...v,
      original_price: Number(v.original_price),
      sale_price: Number(v.sale_price),
      warranty_policy: v.warranty_policy ?? "Bảo hành trọn thời gian sử dụng, 1 đổi 1 nếu lỗi từ hệ thống.",
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    id: row.id,
    category_id: row.category_id ?? "",
    name: row.name,
    slug: row.slug,
    short_description: row.short_description ?? "",
    description: row.description ?? "",
    thumbnail_url: row.thumbnail_url,
    badge: row.badge,
    is_featured: row.is_featured,
    is_active: row.is_active,
    variants,
  };
}

const getCachedCategories = unstable_cache(
  async (): Promise<Category[]> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("categories")
        .select("id, name, slug, icon, sort_order, is_active")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error || !data || data.length === 0) return seedCategories();
      return data.map((c) => ({ ...c, icon: c.icon ?? "Package" }));
    } catch {
      return seedCategories();
    }
  },
  ["catalog:categories"],
  { revalidate: 60, tags: ["catalog"] },
);

const getCachedProducts = unstable_cache(
  async (): Promise<Product[]> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("products")
        .select(
          "id, category_id, name, slug, short_description, description, thumbnail_url, badge, is_featured, is_active, product_variants(*)",
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error || !data || data.length === 0) return seedProducts();
      const mapped = (data as unknown as RawProduct[]).map(mapProduct).filter((p) => p.variants.length > 0);
      return mapped.length > 0 ? mapped : seedProducts();
    } catch {
      return seedProducts();
    }
  },
  ["catalog:products"],
  { revalidate: 60, tags: ["catalog"] },
);

/** Per-request deduplicated + cross-request 60s cached categories. */
export const fetchCategories = cache(async (): Promise<Category[]> => getCachedCategories());

/** Per-request deduplicated + cross-request 60s cached products, with partner per-product/default markup applied. */
export const fetchProducts = cache(async (): Promise<Product[]> => {
  const [raw, partner] = await Promise.all([getCachedProducts(), getActivePartner()]);
  if (!partner) return raw;
  return raw.map((p) => {
    const pct = getProductMarkup(partner, p.id);
    if (pct <= 0) return p;
    return {
      ...p,
      variants: p.variants.map((v) => {
        const sale = applyMarkup(v.sale_price, pct);
        const orig = Math.max(sale, applyMarkup(v.original_price, pct));
        return { ...v, sale_price: sale, original_price: orig };
      }),
    };
  });
});

export async function fetchCategoryBySlug(slug: string): Promise<Category | null> {
  const all = await fetchCategories();
  return all.find((c) => c.slug === slug) ?? seedCategoryBySlug(slug) ?? null;
}

export async function fetchFeaturedProducts(): Promise<Product[]> {
  const all = await fetchProducts();
  const featured = all.filter((p) => p.is_featured);
  return featured.length > 0 ? featured : seedFeatured();
}

export async function fetchProductsByCategory(categoryId: string): Promise<Product[]> {
  const all = await fetchProducts();
  const matched = all.filter((p) => p.category_id === categoryId);
  return matched.length > 0 ? matched : seedProductsByCategory(categoryId);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const all = await fetchProducts();
  return all.find((p) => p.slug === slug) ?? seedProductBySlug(slug) ?? null;
}

export async function searchProductsDb(query: string): Promise<Product[]> {
  const nq = removeDiacritics(query).trim();
  if (!nq) return [];
  const all = await fetchProducts();
  return all.filter((p) => removeDiacritics(`${p.name} ${p.short_description}`).includes(nq));
}
