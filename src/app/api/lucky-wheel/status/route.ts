import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveSiteSlug } from "@/lib/coupons";
import { getActivePartner } from "@/lib/partner";
import { SITE } from "@/lib/site";
import { toPublicPrizes } from "@/lib/lucky-wheel";
import {
  evaluateUserWheelState,
  getLuckyWheelConfig,
  isLuckyWheelEnabledForSite,
} from "@/lib/db/lucky-wheel";
import type { RawClientFingerprint } from "@/lib/anti-fraud";

async function handleStatus(req: Request, fp?: RawClientFingerprint | null) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ show: false }, { headers: { "Cache-Control": "no-store" } });
  }

  const siteSlug = getActiveSiteSlug();
  const [config, partner] = await Promise.all([getLuckyWheelConfig(), getActivePartner()]);

  if (!isLuckyWheelEnabledForSite(config, siteSlug)) {
    return NextResponse.json({ show: false, site_slug: siteSlug }, { headers: { "Cache-Control": "no-store" } });
  }

  const activePrizes = toPublicPrizes(config.prizes);
  if (activePrizes.length < 2) {
    return NextResponse.json({ show: false, site_slug: siteSlug }, { headers: { "Cache-Control": "no-store" } });
  }

  let user: { id: string; email: string } | null = null;
  try {
    const sb = await createClient();
    const { data } = await sb.auth.getUser();
    if (data.user?.id && data.user.email) {
      user = { id: data.user.id, email: data.user.email };
    }
  } catch {
    user = null;
  }

  const state = user
    ? await evaluateUserWheelState({
        req,
        userId: user.id,
        email: user.email,
        siteSlug,
        fp,
        config,
        logBlocked: Boolean(fp?.device_id || fp?.fp_hash),
      })
    : null;

  const brand = partner?.brand_name || SITE.name;
  const zaloUrl = partner?.zalo_url || SITE.zaloUrl;

  return NextResponse.json(
    {
      show: true,
      site_slug: siteSlug,
      brand,
      zalo_url: zaloUrl,
      auto_popup: config.auto_popup,
      title: config.title,
      subtitle: config.subtitle,
      default_free_spins_per_account: config.default_free_spins_per_account,
      purchase_spin_enabled: config.purchase_spin_enabled,
      purchase_spin_start_date: config.purchase_spin_start_date,
      spins_per_paid_order: config.spins_per_paid_order,
      terms_link_text: config.terms_link_text,
      terms_content: config.terms_content,
      updated_at: config.updated_at,
      prizes: activePrizes,
      logged_in: Boolean(user),
      user_state: state
        ? {
            free_spins_total: state.freeSpinsTotal,
            free_spins_used: state.freeSpinsUsed,
            free_spins_remaining: state.freeSpinsRemaining,
            purchase_spins_total: state.purchaseSpinsTotal,
            purchase_spins_used: state.purchaseSpinsUsed,
            purchase_spins_remaining: state.purchaseSpinsRemaining,
            total_spins_remaining: state.totalSpinsRemaining,
            free_spin_blocked_reason: state.freeSpinBlockedReason,
            my_spins: state.mySpins.map((s) => ({
              id: s.id,
              spin_source: s.spin_source,
              prize_name: s.prize_name,
              prize_short_label: s.prize_short_label,
              prize_tier: s.prize_tier,
              reward_type: s.reward_type,
              reward_value: s.reward_value,
              coupon_code: s.coupon_code,
              created_at: s.created_at,
            })),
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(req: Request) {
  return handleStatus(req, null);
}

export async function POST(req: Request) {
  let fp: RawClientFingerprint | null = null;
  try {
    const body = (await req.json()) as { fp?: RawClientFingerprint };
    fp = body.fp ?? null;
  } catch {
    fp = null;
  }
  return handleStatus(req, fp);
}
