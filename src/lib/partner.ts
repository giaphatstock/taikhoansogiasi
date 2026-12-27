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
  /** Optional per-product markup override: { [productId]: percent (0..100) } */
  product_markups: Record<string, number>;
  is_active: boolean;
}

/** Rounds to nearest 1,000 VND when markup > 0 so prices look clean (e.g. 550,000đ). */
export function applyMarkup(basePrice: number, markupPercent: number): number {
  const pct = Math.max(0, Math.min(100, Number(markupPercent) || 0));
  if (pct <= 0) return Math.round(basePrice);
  const raw = basePrice * (1 + pct / 100);
  return Math.round(raw / 1000) * 1000;
}

/** Returns per-product markup if configured by partner, otherwise falls back to store default markup. */
export function getProductMarkup(partner: PartnerSite | null, productId: string): number {
  if (!partner) return 0;
  const override = partner.product_markups?.[productId];
  if (override !== undefined && Number.isFinite(Number(override))) {
    return Math.max(0, Math.min(100, Number(override)));
  }
  return partner.markup_percent;
}

const getPartnerBySlugCached = unstable_cache(
  async (slug: string): Promise<PartnerSite | null> => {
    const fallbackName = (process.env.NEXT_PUBLIC_PARTNER_NAME ?? "").trim() || slug.toUpperCase();
    const fallbackZalo = (process.env.NEXT_PUBLIC_PARTNER_ZALO ?? "").trim() || null;
    const fallbackZaloUrl = fallbackZalo ? `https://zalo.me/${fallbackZalo}` : null;
    const fallback: PartnerSite = {
      id: "",
      user_id: null,
      slug,
      brand_name: fallbackName,
      zalo_phone: fallbackZalo,
      zalo_url: fallbackZaloUrl,
      markup_percent: 0,
      product_markups: {},
      is_active: true,
    };

    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("partners")
        .select("id, user_id, slug, brand_name, zalo_phone, zalo_url, markup_percent, product_markups, is_active")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();

      if (error || !data) {
        // Retry without product_markups in case migration 003 hasn't been applied yet
        const { data: basic } = await supabase
          .from("partners")
          .select("id, user_id, slug, brand_name, zalo_phone, zalo_url, markup_percent, is_active")
          .eq("slug", slug)
          .eq("is_active", true)
          .maybeSingle();
        if (!basic) return fallback;
        return {
          ...basic,
          zalo_phone: basic.zalo_phone || fallbackZalo,
          zalo_url: basic.zalo_url || fallbackZaloUrl,
          markup_percent: Number(basic.markup_percent) || 0,
          product_markups: {},
        };
      }

      return {
        ...data,
        zalo_phone: data.zalo_phone || fallbackZalo,
        zalo_url: data.zalo_url || fallbackZaloUrl,
        markup_percent: Number(data.markup_percent) || 0,
        product_markups: (data.product_markups as Record<string, number> | null) ?? {},
      };
    } catch {
      return fallback;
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
