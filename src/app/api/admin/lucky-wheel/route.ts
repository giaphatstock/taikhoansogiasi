import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveSiteSlug } from "@/lib/coupons";
import {
  getLuckyWheelConfig,
  loadAllLuckyWheelSpins,
  loadBlockedAttempts,
  saveLuckyWheelConfig,
} from "@/lib/db/lucky-wheel";
import type { LuckyWheelConfig } from "@/lib/lucky-wheel";

function ensureMainSiteOnly(): NextResponse | null {
  if (getActiveSiteSlug() !== "main") {
    return NextResponse.json(
      { error: "Chỉ Super Admin trên trang taikhoansogiasi.shop mới được cấu hình Vòng quay may mắn." },
      { status: 403 },
    );
  }
  return null;
}

export async function GET() {
  const siteGuard = ensureMainSiteOnly();
  if (siteGuard) return siteGuard;

  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const [config, spins, blockedAttempts, partnersRes] = await Promise.all([
    getLuckyWheelConfig(),
    loadAllLuckyWheelSpins(),
    loadBlockedAttempts(),
    admin.from("partners").select("slug, brand_name, is_active").order("created_at", { ascending: true }),
  ]);

  const partnerSites = (partnersRes.data ?? []).map((p) => ({
    slug: String(p.slug).trim().toLowerCase(),
    label: p.brand_name || p.slug,
    domainHint: p.slug === "duybeostore" ? "duybeostore.vercel.app" : `Partner: ${p.slug}`,
    is_active: Boolean(p.is_active),
  }));

  // Ensure duybeostore is always selectable even if partner row hasn't been created yet in staging
  if (!partnerSites.some((s) => s.slug === "duybeostore")) {
    partnerSites.push({
      slug: "duybeostore",
      label: "DuyBeo Store",
      domainHint: "duybeostore.vercel.app",
      is_active: true,
    });
  }

  const availableSites = [
    {
      slug: "main",
      label: "Web chính (Hệ Thống Tài Khoản Số Giá Sỉ)",
      domainHint: "taikhoansogiasi.shop / taikhoangiasi.shop",
      is_active: true,
    },
    ...partnerSites,
  ];

  const prizeClaimCounts: Record<string, number> = {};
  for (const s of spins) {
    prizeClaimCounts[s.prize_id] = (prizeClaimCounts[s.prize_id] ?? 0) + 1;
  }

  return NextResponse.json({
    config,
    availableSites,
    prizeClaimCounts,
    stats: {
      totalSpins: spins.length,
      freeSpins: spins.filter((s) => s.spin_source === "free").length,
      purchaseSpins: spins.filter((s) => s.spin_source === "purchase").length,
      vouchersIssued: spins.filter((s) => Boolean(s.coupon_code)).length,
      blockedCount: blockedAttempts.length,
    },
    spins: spins.slice(0, 150),
    blockedAttempts: blockedAttempts.slice(0, 100),
  });
}

export async function PATCH(req: Request) {
  const siteGuard = ensureMainSiteOnly();
  if (siteGuard) return siteGuard;

  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: { config?: Partial<LuckyWheelConfig> };
  try {
    body = (await req.json()) as { config?: Partial<LuckyWheelConfig> };
  } catch {
    return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
  }

  if (!body.config) {
    return NextResponse.json({ error: "Thiếu dữ liệu cấu hình." }, { status: 400 });
  }

  const activePrizes = (body.config.prizes ?? []).filter((p) => p.is_active !== false);
  if (activePrizes.length < 2) {
    return NextResponse.json(
      { error: "Cần ít nhất 2 giải thưởng đang bật để hiển thị trên vòng quay." },
      { status: 400 },
    );
  }

  const { config, error } = await saveLuckyWheelConfig(body.config);
  if (error) return NextResponse.json({ error }, { status: 500 });

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "lucky_wheel.config.update",
    details: {
      enabled: config.enabled,
      enabled_sites: config.enabled_sites,
      default_free_spins_per_account: config.default_free_spins_per_account,
      purchase_spin_start_date: config.purchase_spin_start_date,
      prizes_count: config.prizes.length,
    },
  });

  return NextResponse.json({ ok: true, config });
}
