import { NextResponse } from "next/server";
import { getActiveSiteSlug } from "@/lib/coupons";
import { getActivePartner } from "@/lib/partner";
import { SITE } from "@/lib/site";
import { renderAffiliateNotice } from "@/lib/affiliate";
import { getAffiliateConfig } from "@/lib/db/affiliate";

export async function GET() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ show: false });
  }

  const siteSlug = getActiveSiteSlug();
  const [config, partner] = await Promise.all([getAffiliateConfig(siteSlug), getActivePartner()]);

  if (!config.enabled || !config.notice_enabled) {
    return NextResponse.json({ show: false });
  }

  const brand = partner?.brand_name || SITE.name;
  const title = renderAffiliateNotice(config.notice_title, {
    bonus: config.first_order_bonus,
    percent: config.repeat_order_percent,
    brand,
  });
  const body = renderAffiliateNotice(config.notice_body, {
    bonus: config.first_order_bonus,
    percent: config.repeat_order_percent,
    brand,
  });

  return NextResponse.json(
    {
      show: true,
      site_slug: siteSlug,
      brand,
      title,
      body,
      bonus: config.first_order_bonus,
      percent: config.repeat_order_percent,
      updated_at: config.notice_updated_at ?? "default-v1",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
