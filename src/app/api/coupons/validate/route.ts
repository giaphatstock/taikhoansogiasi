import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyMarkup, getActivePartner, getProductMarkup } from "@/lib/partner";
import {
  COUPON_CODE_RE,
  calculateCouponDiscount,
  getActiveSiteSlug,
  getUserUsedCount,
  normalizeCouponCode,
} from "@/lib/coupons";
import { loadAllCoupons } from "@/lib/db/coupons";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ valid: false, error: "Hệ thống chưa sẵn sàng kiểm tra mã." }, { status: 503 });
  }

  let body: { code?: string; email?: string; items?: { variantId: string; quantity: number }[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ valid: false, error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const code = normalizeCouponCode(body.code);
  if (!COUPON_CODE_RE.test(code)) {
    return NextResponse.json({ valid: false, error: "Mã giảm giá gồm đúng 5 ký tự (chữ và số)." }, { status: 200 });
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const variantIds = rawItems.map((i) => i.variantId).filter((id) => UUID_RE.test(id));
  if (variantIds.length === 0) {
    return NextResponse.json({ valid: false, error: "Giỏ hàng trống." }, { status: 200 });
  }

  async function getUserIdOrNull(): Promise<string | null> {
    try {
      const sb = await createClient();
      const { data } = await sb.auth.getUser();
      return data.user?.id ?? null;
    } catch {
      return null;
    }
  }

  const siteSlug = getActiveSiteSlug();
  const admin = createAdminClient();
  const [userId, coupons, partner, variantsRes] = await Promise.all([
    getUserIdOrNull(),
    loadAllCoupons(),
    getActivePartner(),
    admin.from("product_variants").select("id, product_id, sale_price").in("id", variantIds),
  ]);

  const coupon = coupons.find((c) => c.code === code && c.site_slug === siteSlug);
  if (!coupon || !coupon.is_active) {
    return NextResponse.json({ valid: false, error: "Mã giảm giá không tồn tại hoặc không áp dụng tại cửa hàng này." });
  }

  if (coupon.used_count >= coupon.max_uses) {
    return NextResponse.json({ valid: false, error: "Mã giảm giá đã hết lượt sử dụng." });
  }

  const email = (body.email ?? "").trim().toLowerCase() || null;
  const userUsed = getUserUsedCount(coupon, userId, email);
  if (userUsed >= coupon.max_uses_per_user) {
    return NextResponse.json({
      valid: false,
      error: `Tài khoản này đã dùng hết giới hạn (${coupon.max_uses_per_user} lần) cho mã ${coupon.code}.`,
    });
  }

  const byId = new Map((variantsRes.data ?? []).map((v) => [v.id, v]));
  let sellingTotal = 0;
  let baseTotal = 0;
  for (const item of rawItems) {
    const v = byId.get(item.variantId);
    if (!v) continue;
    const qty = Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1)));
    const basePrice = Number(v.sale_price);
    const pct = getProductMarkup(partner, v.product_id);
    const sellingPrice = pct > 0 ? applyMarkup(basePrice, pct) : basePrice;
    baseTotal += basePrice * qty;
    sellingTotal += sellingPrice * qty;
  }

  const isPartnerSite = Boolean(partner);
  const calc = calculateCouponDiscount({
    coupon,
    sellingTotal,
    baseTotal,
    isPartnerSite,
  });

  if (calc.appliedDiscount <= 0) {
    return NextResponse.json({
      valid: false,
      error: isPartnerSite
        ? "Sản phẩm trong giỏ đang ở giá gốc nên không thể giảm thêm."
        : "Đơn hàng không đủ điều kiện áp dụng mã này.",
    });
  }

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    discount_type: coupon.discount_type,
    discount_value: coupon.discount_value,
    discount_amount: calc.appliedDiscount,
    final_total: calc.finalTotal,
    capped_by_base_price: calc.cappedByBasePrice,
  });
}
