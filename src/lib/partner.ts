import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export interface PartnerSite {
  id: string;
  user_id: string | null;
  slug: string;
  brand_name: string;
  zalo_phone: string | null;
  zalo_url: string | null;
  markup_percent: number;
  is_active: boolean;
}

/** Rounds to nearest 1,000 VND when markup > 0 so prices look clean (e.g. 220,000đ). */
export function applyMarkup(basePrice: number, markupPercent: number): number {
  const pct = Math.max(0, Math.min(100, Number(markupPercent) || 0));
  if (pct <= 0) return Math.round(basePrice);
  const raw = basePrice * (1 + pct / 100);
  return Math.round(raw / 1000) * 1000;
}

const getPartnerBySlugCached = unstable_cache(
  async (slug: string): Promise<PartnerSite | null> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("partners")
        .select("id, user_id, slug, brand_name, zalo_phone, zalo_url, markup_percent, is_active")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      if (error || !data) return null;
      return { ...data, markup_percent: Number(data.markup_percent) || 0 };
    } catch {
      return null;
    }
  },
  ["partner:by-slug"],
  { revalidate: 60, tags: ["partner", "catalog"] },
);

/**
 * Returns the active partner configuration when this deployment is configured
 * with `NEXT_PUBLIC_PARTNER_SLUG`, or `null` for the main store.
 */
export const getActivePartner = cache(async (): Promise<PartnerSite | null> => {
  const slug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
  if (!slug) return null;
  return getPartnerBySlugCached(slug);
});
