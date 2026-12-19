import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  getCategories as seedCategories,
  getCategoryBySlug as seedCategoryBySlug,
  getFeatured as seedFeatured,
  getProductBySlug as seedProductBySlug,
  getProducts as seedProducts,
  getProductsByCategory as seedProductsByCategory,
} from "@/lib/catalog";
import { removeDiacritics } from "@/lib/format";
import type { Category, Product, ProductVariant } from "@/types/catalog";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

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

export async function fetchCategories(): Promise<Category[]> {
  try {
    const supabase = await createClient();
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
}

export async function fetchCategoryBySlug(slug: string): Promise<Category | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, slug, icon, sort_order, is_active")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();
    if (error) return seedCategoryBySlug(slug) ?? null;
    if (!data) return seedCategoryBySlug(slug) ?? null;
    return { ...data, icon: data.icon ?? "Package" };
  } catch {
    return seedCategoryBySlug(slug) ?? null;
  }
}

export async function fetchProducts(): Promise<Product[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("products")
      .select("id, category_id, name, slug, short_description, description, thumbnail_url, badge, is_featured, is_active, product_variants(*)")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error || !data || data.length === 0) return seedProducts();
    const mapped = (data as unknown as RawProduct[]).map(mapProduct).filter((p) => p.variants.length > 0);
    return mapped.length > 0 ? mapped : seedProducts();
  } catch {
    return seedProducts();
  }
}

export async function fetchFeaturedProducts(): Promise<Product[]> {
  const all = await fetchProducts();
  const featured = all.filter((p) => p.is_featured);
  return featured.length > 0 ? featured : seedFeatured();
}

export async function fetchProductsByCategory(categoryId: string): Promise<Product[]> {
  const all = await fetchProducts();
  const matched = all.filter((p) => p.category_id === categoryId);
  if (matched.length > 0) return matched;
  return seedProductsByCategory(categoryId);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("products")
      .select("id, category_id, name, slug, short_description, description, thumbnail_url, badge, is_featured, is_active, product_variants(*)")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) return seedProductBySlug(slug) ?? null;
    const mapped = mapProduct(data as unknown as RawProduct);
    return mapped.variants.length > 0 ? mapped : seedProductBySlug(slug) ?? null;
  } catch {
    return seedProductBySlug(slug) ?? null;
  }
}

export async function searchProductsDb(query: string): Promise<Product[]> {
  const nq = removeDiacritics(query).trim();
  if (!nq) return [];
  const all = await fetchProducts();
  return all.filter((p) => removeDiacritics(`${p.name} ${p.short_description}`).includes(nq));
}

export async function fetchAppSettings(): Promise<{ vietqr: VietQRConfig; company: CompanyConfig }> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
    const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
    return {
      vietqr: { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) },
      company: { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) },
    };
  } catch {
    return { vietqr: DEFAULT_VIETQR, company: DEFAULT_COMPANY };
  }
}
