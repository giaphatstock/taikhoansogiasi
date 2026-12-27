import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { DEFAULT_HERO_SLIDES, normalizeHeroSlides, type HeroSlideItem } from "@/lib/hero";

export const HERO_SETTINGS_KEY = "public_hero_slides";

const getCachedHeroSlides = unstable_cache(
  async (): Promise<HeroSlideItem[]> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", HERO_SETTINGS_KEY)
        .maybeSingle();
      if (error || !data?.value) return DEFAULT_HERO_SLIDES;
      return normalizeHeroSlides(data.value);
    } catch {
      return DEFAULT_HERO_SLIDES;
    }
  },
  ["storefront:hero-slides"],
  { revalidate: 60, tags: ["hero"] },
);

export const fetchHeroSlides = cache(async (): Promise<HeroSlideItem[]> => getCachedHeroSlides());
