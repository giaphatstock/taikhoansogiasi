import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/auth/rbac";
import { resolveActivePartnerOwner } from "@/lib/db/partner-owners";
import type { AffiliateConfig } from "@/lib/affiliate";
import {
  getAffiliateConfig,
  loadAllAffiliateEarnings,
  loadAllAffiliatePayouts,
  loadAllAffiliateProfiles,
  saveAffiliateConfig,
  saveAllAffiliatePayouts,
} from "@/lib/db/affiliate";

export async function GET() {
  const resolved = await resolveActivePartnerOwner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const siteSlug = resolved.partner.slug;
  const [config, profiles, earnings, payouts] = await Promise.all([
    getAffiliateConfig(siteSlug),
    loadAllAffiliateProfiles(),
    loadAllAffiliateEarnings(),
    loadAllAffiliatePayouts(),
  ]);

  const siteProfiles = profiles.filter((p) => p.site_slug === siteSlug);
  const siteEarnings = earnings.filter((e) => e.site_slug === siteSlug);
  const sitePayouts = payouts.filter((p) => p.site_slug === siteSlug);

  return NextResponse.json({
    site_slug: siteSlug,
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
  const resolved = await resolveActivePartnerOwner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const siteSlug = resolved.partner.slug;
  const body = (await req.json()) as {
    config?: AffiliateConfig;
    payoutId?: string;
    payoutStatus?: "approved" | "rejected";
  };

  if (body.config) {
    const { error } = await saveAffiliateConfig(siteSlug, body.config);
    if (error) return NextResponse.json({ error }, { status: 500 });
    await writeAuditLog({
      actorId: resolved.user.id,
      source: "web_admin",
      action: "partner.affiliate.config.update",
      details: { site_slug: siteSlug, config: body.config },
    });
    return NextResponse.json({ ok: true });
  }

  if (body.payoutId && body.payoutStatus) {
    const all = await loadAllAffiliatePayouts();
    const target = all.find((p) => p.id === body.payoutId && p.site_slug === siteSlug);
    if (!target) return NextResponse.json({ error: "Không tìm thấy yêu cầu rút tiền." }, { status: 404 });

    const next = all.map((p) =>
      p.id === body.payoutId && p.site_slug === siteSlug
        ? { ...p, status: body.payoutStatus!, processed_at: new Date().toISOString() }
        : p,
    );
    const { error } = await saveAllAffiliatePayouts(next);
    if (error) return NextResponse.json({ error }, { status: 500 });

    await writeAuditLog({
      actorId: resolved.user.id,
      source: "web_admin",
      action: `partner.affiliate.payout.${body.payoutStatus}`,
      details: { site_slug: siteSlug, payoutId: body.payoutId, amount: target.amount },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
}
