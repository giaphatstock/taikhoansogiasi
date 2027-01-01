import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateCode } from "@/lib/vietqr";
import { createPay2SGatewayOrder, loadPay2SAndBankConfig } from "@/lib/pay2s";
import { applyMarkup, getActivePartner, getProductMarkup } from "@/lib/partner";
import {
  COUPON_CODE_RE,
  calculateCouponDiscount,
  getActiveSiteSlug,
  getUserUsedCount,
  normalizeCouponCode,
} from "@/lib/coupons";
import { attachPendingCouponToOrder, loadAllCoupons, recordCouponRedemption } from "@/lib/db/coupons";
import { normalizeReferralCode, REFERRAL_CODE_RE } from "@/lib/affiliate";
import {
  attachPendingReferral,
  extractClientIp,
  findAffiliateByCode,
  findBuyerBinding,
  getAffiliateConfig,
  isSelfReferralFraud,
  recordAffiliateReward,
} from "@/lib/db/affiliate";
import {
  evaluateFraudRisk,
  loadUserSignalsMap,
  recordUserSignals,
  type RawClientFingerprint,
} from "@/lib/anti-fraud";
import { formatVND } from "@/lib/format";
import { grantPurchaseSpinForOrder } from "@/lib/db/lucky-wheel";

interface CreateOrderBody {
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  coupon_code?: string;
  referral_code?: string;
  device_id?: string;
  fp?: RawClientFingerprint;
  items?: { variantId: string; quantity: number }[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  let body: CreateOrderBody;
  try {
    body = (await req.json()) as CreateOrderBody;
  } catch {
    return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const name = (body.customer_name ?? "").trim();
  const email = (body.customer_email ?? "").trim().toLowerCase();
  const phone = (body.customer_phone ?? "").trim() || null;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Vui lòng nhập họ và tên." }, { status: 400 });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Email không hợp lệ." }, { status: 400 });
  }
  if (rawItems.length === 0) {
    return NextResponse.json({ error: "Giỏ hàng trống." }, { status: 400 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Hệ thống chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên server." },
      { status: 503 },
    );
  }

  // Optional logged-in user (kept on getUser(): order creation is a sensitive write)
  async function getUserIdOrNull(): Promise<string | null> {
    try {
      const sb = await createClient();
      const { data } = await sb.auth.getUser();
      return data.user?.id ?? null;
    } catch {
      return null; /* guest checkout */
    }
  }

  const admin = createAdminClient();
  const variantIds = rawItems.map((i) => i.variantId).filter((id) => UUID_RE.test(id));
  if (variantIds.length === 0) {
    return NextResponse.json(
      { error: "Sản phẩm trong giỏ chưa đồng bộ với database. Vui lòng xóa giỏ và chọn lại sản phẩm." },
      { status: 400 },
    );
  }

  // Independent round-trips run in parallel.
  const [userId, variantsRes, partner, payConfig] = await Promise.all([
    getUserIdOrNull(),
    admin
      .from("product_variants")
      .select("id, product_id, name, sale_price, stock_status, products(id, name, is_active)")
      .in("id", variantIds),
    getActivePartner(),
    loadPay2SAndBankConfig().catch(() => null),
  ]);
  const { data: variants, error: varErr } = variantsRes;

  if (varErr || !variants || variants.length === 0) {
    return NextResponse.json({ error: "Không tìm thấy gói sản phẩm hợp lệ trong hệ thống." }, { status: 400 });
  }

  interface DbVariant {
    id: string;
    product_id: string;
    name: string;
    sale_price: number;
    stock_status: string;
    products: { id: string; name: string; is_active: boolean } | null;
  }

  const byId = new Map((variants as unknown as DbVariant[]).map((v) => [v.id, v]));
  const orderItems: {
    product_id: string;
    variant_id: string;
    product_name_snapshot: string;
    variant_name_snapshot: string;
    unit_price: number;
    quantity: number;
  }[] = [];
  let baseAmount = 0;

  for (const reqItem of rawItems) {
    const v = byId.get(reqItem.variantId);
    const qty = Math.max(1, Math.min(99, Math.floor(Number(reqItem.quantity) || 1)));
    if (!v || !v.products || !v.products.is_active) {
      return NextResponse.json({ error: "Một số sản phẩm không còn kinh doanh." }, { status: 400 });
    }
    if (v.stock_status === "out_of_stock") {
      return NextResponse.json({ error: `Gói "${v.products.name} - ${v.name}" đã tạm hết hàng.` }, { status: 400 });
    }
    const basePrice = Number(v.sale_price);
    const pct = getProductMarkup(partner, v.product_id);
    const sellingPrice = pct > 0 ? applyMarkup(basePrice, pct) : basePrice;
    baseAmount += basePrice * qty;
    orderItems.push({
      product_id: v.product_id,
      variant_id: v.id,
      product_name_snapshot: v.products.name,
      variant_name_snapshot: v.name,
      unit_price: sellingPrice,
      quantity: qty,
    });
  }

  const sellingTotal = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
  const partnerId = partner?.id || null;

  // Server-side coupon validation & discount calculation
  const rawCouponCode = normalizeCouponCode(body.coupon_code);
  let appliedCoupon: { id: string; code: string; site_slug: string; discountAmount: number } | null = null;

  if (rawCouponCode) {
    if (!COUPON_CODE_RE.test(rawCouponCode)) {
      return NextResponse.json({ error: "Mã giảm giá không hợp lệ." }, { status: 400 });
    }
    const siteSlug = getActiveSiteSlug();
    const allCoupons = await loadAllCoupons();
    const coupon = allCoupons.find((c) => c.code === rawCouponCode && c.site_slug === siteSlug && c.is_active);
    if (!coupon) {
      return NextResponse.json({ error: "Mã giảm giá không tồn tại hoặc không áp dụng tại cửa hàng này." }, { status: 400 });
    }
    if (coupon.used_count >= coupon.max_uses) {
      return NextResponse.json({ error: "Mã giảm giá đã hết lượt sử dụng." }, { status: 400 });
    }
    if (getUserUsedCount(coupon, userId, email) >= coupon.max_uses_per_user) {
      return NextResponse.json(
        { error: `Tài khoản này đã dùng hết giới hạn (${coupon.max_uses_per_user} lần) cho mã ${coupon.code}.` },
        { status: 400 },
      );
    }
    const calc = calculateCouponDiscount({
      coupon,
      sellingTotal,
      baseTotal: baseAmount,
      isPartnerSite: Boolean(partner),
    });
    if (calc.appliedDiscount > 0) {
      appliedCoupon = {
        id: coupon.id,
        code: coupon.code,
        site_slug: coupon.site_slug,
        discountAmount: calc.appliedDiscount,
      };
    }
  }

  const totalAmount = Math.max(0, sellingTotal - (appliedCoupon?.discountAmount ?? 0));
  const commissionAmount = partnerId ? Math.max(0, totalAmount - baseAmount) : 0;
  const initialStatus = totalAmount === 0 ? "paid_processing" : "pending_payment";
  const initialAdminNote = appliedCoupon
    ? `[MÃ GIẢM GIÁ: ${appliedCoupon.code} -${formatVND(appliedCoupon.discountAmount)}]`
    : null;

  // Retry ticket_code generation up to 3 times on unique collision
  let createdOrder: { id: string; ticket_code: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ticketCode = generateCode("TK");
    const { data, error } = await admin
      .from("orders")
      .insert({
        ticket_code: ticketCode,
        user_id: userId,
        customer_name: name,
        customer_email: email,
        customer_phone: phone,
        total_amount: totalAmount,
        base_amount: baseAmount,
        commission_amount: commissionAmount,
        partner_id: partnerId,
        status: initialStatus,
        payment_method: "vietqr",
        admin_note: initialAdminNote,
      })
      .select("id, ticket_code")
      .single();

    if (!error && data) {
      createdOrder = data;
      break;
    }
  }

  if (!createdOrder) {
    return NextResponse.json({ error: "Không thể tạo mã Ticket. Vui lòng thử lại." }, { status: 500 });
  }

  const { error: itemsErr } = await admin
    .from("order_items")
    .insert(orderItems.map((i) => ({ ...i, order_id: createdOrder.id })));

  if (itemsErr) {
    return NextResponse.json({ error: "Lỗi lưu chi tiết đơn hàng." }, { status: 500 });
  }

  if (appliedCoupon) {
    await attachPendingCouponToOrder(createdOrder.id, {
      couponId: appliedCoupon.id,
      code: appliedCoupon.code,
      site_slug: appliedCoupon.site_slug,
      userId,
      email,
      discount_amount: appliedCoupon.discountAmount,
      created_at: new Date().toISOString(),
    }).catch(() => {});

    // If a 100% coupon on the main site brings total to 0 VND, redeem immediately
    if (totalAmount === 0) {
      await recordCouponRedemption(createdOrder.id).catch(() => {});
    }
  }

  // Affiliate referral attribution (strictly isolated per site_slug, multi-layer anti-fraud checked, rewarded only after payment completes)
  try {
    const buyerIp = extractClientIp(req);
    const buyerDeviceId = (body.fp?.device_id ?? body.device_id ?? "").trim() || null;
    const buyerFpHash = (body.fp?.fp_hash ?? "").trim() || null;

    // Always record buyer signals (IP, device, Canvas/WebGL/Audio/Font fp_hash, phone)
    await recordUserSignals({
      userId,
      email,
      ip: buyerIp,
      deviceId: buyerDeviceId,
      fpHash: buyerFpHash,
      phone,
    }).catch(() => {});

    const siteSlug = getActiveSiteSlug();
    const [affConfig, signalsMap] = await Promise.all([
      getAffiliateConfig(siteSlug),
      loadUserSignalsMap(),
    ]);
    const fraudRisk = evaluateFraudRisk({ req, email, phone, fp: body.fp });

    if (affConfig.enabled && totalAmount > 0 && !fraudRisk.blockAllReward) {
      const explicitRefCode = normalizeReferralCode(body.referral_code);
      let refUserId: string | null = null;
      let refCode: string | null = null;

      // 1. Existing buyer -> referrer binding on this site (including secondary device/IP/phone/fpHash signals)
      const existingBinding = await findBuyerBinding(siteSlug, userId, email, {
        phone,
        ip: buyerIp,
        deviceId: buyerDeviceId,
        fpHash: buyerFpHash,
      });
      if (existingBinding) {
        const boundReferrer = await findAffiliateByCode(siteSlug, existingBinding.referrer_code);
        if (
          !boundReferrer ||
          !isSelfReferralFraud(
            boundReferrer,
            {
              userId,
              email,
              ip: buyerIp,
              deviceId: buyerDeviceId,
              fpHash: buyerFpHash,
              phone,
            },
            signalsMap,
          )
        ) {
          refUserId = existingBinding.referrer_user_id;
          refCode = existingBinding.referrer_code;
        }
      } else if (explicitRefCode && REFERRAL_CODE_RE.test(explicitRefCode)) {
        const referrer = await findAffiliateByCode(siteSlug, explicitRefCode);
        if (
          referrer &&
          !isSelfReferralFraud(
            referrer,
            {
              userId,
              email,
              ip: buyerIp,
              deviceId: buyerDeviceId,
              fpHash: buyerFpHash,
              phone,
            },
            signalsMap,
          )
        ) {
          refUserId = referrer.user_id;
          refCode = referrer.code;
        }
      }

      if (refUserId && refCode) {
        await attachPendingReferral(createdOrder.id, {
          site_slug: siteSlug,
          referrer_user_id: refUserId,
          referrer_code: refCode,
          order_id: createdOrder.id,
          ticket_code: createdOrder.ticket_code,
          buyer_user_id: userId,
          buyer_email: email,
          buyer_phone: phone,
          buyer_ip: buyerIp,
          buyer_device_id: buyerDeviceId,
          buyer_fp_hash: buyerFpHash,
          order_amount: totalAmount,
          created_at: new Date().toISOString(),
        });
        if (initialStatus === "paid_processing") {
          await recordAffiliateReward(createdOrder.id).catch(() => {});
        }
      }
    }
  } catch {
    /* non-blocking: never fail checkout if affiliate lookup fails */
  }

  if (initialStatus === "paid_processing") {
    await grantPurchaseSpinForOrder(createdOrder.id).catch(() => {});
  }

  // If Pay2S Gateway mode is active & configured, create hosted Pay2S checkout link
  let payUrl: string | null = null;
  try {
    if (!payConfig) throw new Error("pay config unavailable");
    const { pay2s, vietqr } = payConfig;
    if (pay2s.mode === "gateway" && pay2s.partner_code && pay2s.access_key && pay2s.secret_key) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
      const gw = await createPay2SGatewayOrder({
        ticketCode: createdOrder.ticket_code,
        amount: totalAmount,
        pay2s,
        vietqr,
        siteUrl,
      });
      if (gw.payUrl) payUrl = gw.payUrl;
    }
  } catch {
    /* fallback to in-app VietQR + Pay2S Webhook page */
  }

  return NextResponse.json({ ticket_code: createdOrder.ticket_code, id: createdOrder.id, payUrl }, { status: 201 });
}
