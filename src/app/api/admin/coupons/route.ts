import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import {
  COUPON_CODE_RE,
  generateCouponCode,
  normalizeCouponCode,
  type CouponDiscountType,
  type CouponRecord,
} from "@/lib/coupons";
import { loadAllCoupons, saveAllCoupons } from "@/lib/db/coupons";

const MAIN_SITE = "main";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const all = await loadAllCoupons();
  const coupons = all
    .filter((c) => c.site_slug === MAIN_SITE)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return NextResponse.json({ coupons });
}

export async function POST(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    code?: string;
    discount_type?: CouponDiscountType;
    discount_value?: number;
    max_uses?: number;
    max_uses_per_user?: number;
  };

  const code = body.code?.trim() ? normalizeCouponCode(body.code) : generateCouponCode();
  if (!COUPON_CODE_RE.test(code)) {
    return NextResponse.json({ error: "Mã giảm giá phải gồm đúng 5 ký tự chữ và số (A–Z, 0–9)." }, { status: 400 });
  }

  const discountType: CouponDiscountType = body.discount_type === "percent" ? "percent" : "fixed";
  const rawValue = Math.round(Number(body.discount_value) || 0);
  if (discountType === "percent" && (rawValue < 1 || rawValue > 100)) {
    return NextResponse.json({ error: "Phần trăm giảm phải từ 1% đến 100%." }, { status: 400 });
  }
  if (discountType === "fixed" && rawValue < 1000) {
    return NextResponse.json({ error: "Số tiền giảm tối thiểu 1.000đ." }, { status: 400 });
  }

  const maxUses = Math.max(1, Math.min(100000, Math.floor(Number(body.max_uses) || 1)));
  const maxUsesPerUser = Math.max(1, Math.min(maxUses, Math.floor(Number(body.max_uses_per_user) || 1)));

  const all = await loadAllCoupons();
  if (all.some((c) => c.code === code && c.site_slug === MAIN_SITE)) {
    return NextResponse.json({ error: `Mã "${code}" đã tồn tại trên hệ thống.` }, { status: 409 });
  }

  const created: CouponRecord = {
    id: crypto.randomUUID(),
    code,
    site_slug: MAIN_SITE,
    discount_type: discountType,
    discount_value: rawValue,
    max_uses: maxUses,
    max_uses_per_user: maxUsesPerUser,
    used_count: 0,
    user_uses: {},
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const { error } = await saveAllCoupons([created, ...all]);
  if (error) return NextResponse.json({ error }, { status: 500 });

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "coupon.create",
    details: { code, site_slug: MAIN_SITE, discountType, rawValue, maxUses, maxUsesPerUser },
  });

  return NextResponse.json({ coupon: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as { id?: string; is_active?: boolean };
  if (!body.id) return NextResponse.json({ error: "Thiếu id mã giảm giá." }, { status: 400 });

  const all = await loadAllCoupons();
  const next = all.map((c) =>
    c.id === body.id && c.site_slug === MAIN_SITE ? { ...c, is_active: Boolean(body.is_active) } : c,
  );
  const { error } = await saveAllCoupons(next);
  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id mã giảm giá." }, { status: 400 });

  const all = await loadAllCoupons();
  const next = all.filter((c) => !(c.id === id && c.site_slug === MAIN_SITE));
  const { error } = await saveAllCoupons(next);
  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ ok: true });
}
