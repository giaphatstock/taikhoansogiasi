import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveSiteSlug } from "@/lib/coupons";
import { performLuckyWheelSpin } from "@/lib/db/lucky-wheel";
import type { RawClientFingerprint } from "@/lib/anti-fraud";
import type { LuckyWheelSpinSource } from "@/lib/lucky-wheel";

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Hệ thống chưa cấu hình đầy đủ." }, { status: 503 });
  }

  const sb = await createClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user?.id || !user.email) {
    return NextResponse.json({ error: "Bạn cần đăng nhập để tham gia Vòng quay may mắn." }, { status: 401 });
  }

  const { data: profile } = await sb
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  let fp: RawClientFingerprint | null = null;
  let preferredSource: LuckyWheelSpinSource | undefined;
  try {
    const body = (await req.json()) as {
      fp?: RawClientFingerprint;
      spin_source?: LuckyWheelSpinSource;
    };
    fp = body.fp ?? null;
    if (body.spin_source === "free" || body.spin_source === "purchase") {
      preferredSource = body.spin_source;
    }
  } catch {
    /* ignore malformed body */
  }

  const siteSlug = getActiveSiteSlug();
  const result = await performLuckyWheelSpin({
    req,
    userId: user.id,
    email: user.email,
    fullName: profile?.full_name || user.email,
    siteSlug,
    fp,
    preferredSource,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    prize_index: result.prizeIndex,
    prize: {
      id: result.prize.id,
      name: result.prize.name,
      short_label: result.prize.short_label,
      description: result.prize.description,
      color: result.prize.color,
      tier: result.prize.tier,
      reward_type: result.prize.reward_type,
      reward_value: result.prize.reward_value,
    },
    spin: {
      id: result.spin.id,
      spin_source: result.spin.spin_source,
      prize_name: result.spin.prize_name,
      prize_short_label: result.spin.prize_short_label,
      prize_tier: result.spin.prize_tier,
      reward_type: result.spin.reward_type,
      reward_value: result.spin.reward_value,
      coupon_code: result.spin.coupon_code,
      created_at: result.spin.created_at,
    },
    user_state: {
      free_spins_total: result.state.freeSpinsTotal,
      free_spins_used: result.state.freeSpinsUsed,
      free_spins_remaining: result.state.freeSpinsRemaining,
      purchase_spins_total: result.state.purchaseSpinsTotal,
      purchase_spins_used: result.state.purchaseSpinsUsed,
      purchase_spins_remaining: result.state.purchaseSpinsRemaining,
      total_spins_remaining: result.state.totalSpinsRemaining,
      free_spin_blocked_reason: result.state.freeSpinBlockedReason,
      my_spins: result.state.mySpins.map((s) => ({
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
    },
  });
}
