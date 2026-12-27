import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import type { AffiliateConfig } from "@/lib/affiliate";
import {
  getAffiliateConfig,
  loadAllAffiliateEarnings,
  loadAllAffiliatePayouts,
  loadAllAffiliateProfiles,
  saveAffiliateConfig,
  saveAllAffiliatePayouts,
} from "@/lib/db/affiliate";

const MAIN_SITE = "main";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [config, profiles, earnings, payouts] = await Promise.all([
    getAffiliateConfig(MAIN_SITE),
    loadAllAffiliateProfiles(),
    loadAllAffiliateEarnings(),
    loadAllAffiliatePayouts(),
  ]);

  const siteProfiles = profiles.filter((p) => p.site_slug === MAIN_SITE);
  const siteEarnings = earnings.filter((e) => e.site_slug === MAIN_SITE);
  const sitePayouts = payouts.filter((p) => p.site_slug === MAIN_SITE);

  return NextResponse.json({
    site_slug: MAIN_SITE,
    config,
    stats: {
      totalAffiliates: siteProfiles.length,
      totalRewards: siteEarnings.reduce((s, e) => s + Number(e.reward_amount), 0),
      pendingPayouts: sitePayouts.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0),
      paidOut: sitePayouts.filter((p) => p.status === "approved").reduce((s, p) => s + Number(p.amount), 0),
    },
    earnings: siteEarnings.slice(0, 100),
    payouts: sitePayouts.slice(0, 100),
  });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    config?: AffiliateConfig;
    payoutId?: string;
    payoutStatus?: "approved" | "rejected";
  };

  if (body.config) {
    const { error } = await saveAffiliateConfig(MAIN_SITE, body.config);
    if (error) return NextResponse.json({ error }, { status: 500 });
    await writeAuditLog({
      actorId: auth.actor.id,
      source: "web_admin",
      action: "affiliate.config.update",
      details: { site_slug: MAIN_SITE, config: body.config },
    });
    return NextResponse.json({ ok: true });
  }

  if (body.payoutId && body.payoutStatus) {
    const all = await loadAllAffiliatePayouts();
    const target = all.find((p) => p.id === body.payoutId && p.site_slug === MAIN_SITE);
    if (!target) return NextResponse.json({ error: "Không tìm thấy yêu cầu rút tiền." }, { status: 404 });

    const next = all.map((p) =>
      p.id === body.payoutId && p.site_slug === MAIN_SITE
        ? { ...p, status: body.payoutStatus!, processed_at: new Date().toISOString() }
        : p,
    );
    const { error } = await saveAllAffiliatePayouts(next);
    if (error) return NextResponse.json({ error }, { status: 500 });

    await writeAuditLog({
      actorId: auth.actor.id,
      source: "web_admin",
      action: `affiliate.payout.${body.payoutStatus}`,
      details: { site_slug: MAIN_SITE, payoutId: body.payoutId, amount: target.amount },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
}
