import type { MetadataRoute } from "next";
import { fetchCategories, fetchProducts } from "@/lib/db/catalog";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.vercel.app").replace(/\/$/, "");
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/tra-cuu`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  try {
    const [categories, products] = await Promise.all([fetchCategories(), fetchProducts()]);

    const categoryEntries: MetadataRoute.Sitemap = categories.map((c) => ({
      url: `${siteUrl}/danh-muc/${c.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
      url: `${siteUrl}/san-pham/${p.slug}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    }));

    return [...staticEntries, ...categoryEntries, ...productEntries];
  } catch {
    return staticEntries;
  }
}
