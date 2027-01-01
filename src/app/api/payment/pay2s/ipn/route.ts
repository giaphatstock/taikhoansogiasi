import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { notifyOrderPaidTelegram } from "@/lib/telegram/notify";
import { recordCouponRedemption } from "@/lib/db/coupons";
import { recordAffiliateReward } from "@/lib/db/affiliate";
import { grantPurchaseSpinForOrder } from "@/lib/db/lucky-wheel";
import { extractTicketCandidates, loadPay2SAndBankConfig, safeEqual } from "@/lib/pay2s";
import { formatVND } from "@/lib/format";

interface Pay2SIpnBody {
  partnerCode?: string;
  orderId?: string;
  requestId?: string;
  amount?: number | string;
  orderInfo?: string;
  orderType?: string;
  transId?: string | number;
  resultCode?: number | string;
  message?: string;
  payType?: string;
  responseTime?: number | string;
  extraData?: string;
  signature?: string;
}

/**
 * Pay2S Payment Gateway IPN callback.
 * Verifies secret key signature (if provided) and marks matching order as paid_processing.
 */
export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ success: false }, { status: 503 });
  }

  const { pay2s } = await loadPay2SAndBankConfig();
  if (!pay2s.secret_key) {
    return NextResponse.json({ success: false, error: "Pay2S secret_key chưa cấu hình" }, { status: 503 });
  }

  let body: Pay2SIpnBody;
  try {
    body = (await req.json()) as Pay2SIpnBody;
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  // Verify partnerCode matches
  if (pay2s.partner_code && body.partnerCode && body.partnerCode !== pay2s.partner_code) {
    return NextResponse.json({ success: false, error: "Invalid partnerCode" }, { status: 401 });
  }

  // Verify HMAC-SHA256 signature if present
  if (body.signature && pay2s.access_key) {
    const raw =
      `accessKey=${pay2s.access_key}` +
      `&amount=${body.amount ?? ""}` +
      `&extraData=${body.extraData ?? ""}` +
      `&message=${body.message ?? ""}` +
      `&orderId=${body.orderId ?? ""}` +
      `&orderInfo=${body.orderInfo ?? ""}` +
      `&orderType=${body.orderType ?? ""}` +
      `&partnerCode=${body.partnerCode ?? ""}` +
      `&payType=${body.payType ?? ""}` +
      `&requestId=${body.requestId ?? ""}` +
      `&responseTime=${body.responseTime ?? ""}` +
      `&resultCode=${body.resultCode ?? ""}` +
      `&transId=${body.transId ?? ""}`;
    const expected = crypto.createHmac("sha256", pay2s.secret_key).update(raw).digest("hex");
    if (!safeEqual(expected, String(body.signature))) {
      return NextResponse.json({ success: false, error: "Invalid signature" }, { status: 401 });
    }
  }

  if (Number(body.resultCode) !== 0) {
    return NextResponse.json({ success: true, ignored: true });
  }

  const candidates = extractTicketCandidates(String(body.orderId ?? ""));
  if (candidates.length === 0) return NextResponse.json({ success: true });

  const amount = Number(body.amount ?? 0);
  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, order_items(*)")
    .in("ticket_code", candidates)
    .eq("status", "pending_payment")
    .maybeSingle();

  if (!order || amount < Number(order.total_amount)) {
    return NextResponse.json({ success: true });
  }

  const { data: updated } = await admin
    .from("orders")
    .update({
      status: "paid_processing",
      admin_note: `[PAY2S GATEWAY] Đã thanh toán ${formatVND(amount)} — TransID: ${body.transId ?? ""}`,
    })
    .eq("id", order.id)
    .eq("status", "pending_payment")
    .select("id")
    .maybeSingle();

  if (updated) {
    await recordCouponRedemption(order.id).catch(() => {});
    await recordAffiliateReward(order.id).catch(() => {});
    await grantPurchaseSpinForOrder(order.id).catch(() => {});

    await writeAuditLog({
      actorId: "pay2s_ipn",
      source: "web_admin",
      action: "payment.pay2s_ipn_verified",
      details: { ticket_code: order.ticket_code, amount, transId: body.transId },
    });

    await notifyOrderPaidTelegram({
      id: order.id,
      ticket_code: order.ticket_code,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      customer_phone: order.customer_phone,
      total_amount: Number(order.total_amount),
      status: "paid_processing",
      items: (order.order_items ?? []).map((i) => ({
        product_name_snapshot: i.product_name_snapshot,
        variant_name_snapshot: i.variant_name_snapshot,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
      })),
    });
  }

  return NextResponse.json({ success: true });
}
