import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { notifyOrderPaidTelegram } from "@/lib/telegram/notify";
import { recordCouponRedemption } from "@/lib/db/coupons";
import { recordAffiliateReward } from "@/lib/db/affiliate";
import { grantPurchaseSpinForOrder } from "@/lib/db/lucky-wheel";
import { extractTicketCandidates, safeEqual } from "@/lib/pay2s";
import { formatVND } from "@/lib/format";

interface SePayWebhookBody {
  id?: number | string;
  gateway?: string;
  transactionDate?: string;
  accountNumber?: string;
  subAccount?: string | null;
  code?: string | null;
  content?: string;
  transferType?: string;
  description?: string;
  transferAmount?: number;
  accumulated?: number;
  referenceCode?: string;
}

/**
 * SePay Bank Transaction Webhook (Techcombank, MB, ACB, VCB, ...).
 * Header: `Authorization: Apikey <SEPAY_API_KEY>`
 * Must respond HTTP 200 `{ "success": true }`.
 */
export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ success: false, error: "Server misconfigured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: settingRow } = await admin.from("app_settings").select("value").eq("key", "sepay").maybeSingle();
  const dbKey = (settingRow?.value as { api_key?: string } | undefined)?.api_key ?? "";
  const expectedKey = dbKey || process.env.SEPAY_API_KEY || "";

  if (!expectedKey) {
    return NextResponse.json({ success: false, error: "SePay API Key chưa được cấu hình" }, { status: 503 });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const providedKey = authHeader.replace(/^Apikey\s+/i, "").replace(/^Bearer\s+/i, "").trim();
  if (!providedKey || !safeEqual(providedKey, expectedKey)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let tx: SePayWebhookBody;
  try {
    tx = (await req.json()) as SePayWebhookBody;
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  // Only process incoming bank transfers
  if (String(tx.transferType ?? "").toLowerCase() !== "in") {
    return NextResponse.json({ success: true, ignored: "not_incoming" });
  }

  const amount = Number(tx.transferAmount ?? 0);
  if (amount <= 0) {
    return NextResponse.json({ success: true, ignored: "zero_amount" });
  }

  const searchText = [tx.code, tx.content, tx.description].filter(Boolean).join(" ");
  const candidates = extractTicketCandidates(searchText);
  if (candidates.length === 0) {
    return NextResponse.json({ success: true, ignored: "no_ticket_code" });
  }

  const { data: order } = await admin
    .from("orders")
    .select(
      "id, ticket_code, customer_name, customer_email, customer_phone, total_amount, commission_amount, partner_id, status, partners(brand_name), order_items(*)",
    )
    .in("ticket_code", candidates)
    .eq("status", "pending_payment")
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ success: true, ignored: "order_not_pending" });
  }

  const requiredAmount = Number(order.total_amount);
  const txRef = tx.referenceCode || String(tx.id ?? "");
  const txNote = `SePay (${tx.gateway || "Bank"} #${txRef}) nhận ${formatVND(amount)} lúc ${tx.transactionDate || new Date().toISOString()}`;

  // Do NOT approve if customer underpaid
  if (amount < requiredAmount) {
    await admin
      .from("orders")
      .update({ admin_note: `[CHUYỂN THIẾU] ${txNote} — Cần ${formatVND(requiredAmount)}` })
      .eq("id", order.id);
    return NextResponse.json({ success: true, underpaid: true });
  }

  const { data: updated } = await admin
    .from("orders")
    .update({ status: "paid_processing", admin_note: `[SEPAY AUTO-VERIFIED] ${txNote}` })
    .eq("id", order.id)
    .eq("status", "pending_payment")
    .select("id")
    .maybeSingle();

  if (!updated) {
    return NextResponse.json({ success: true, duplicate: true });
  }

  await recordCouponRedemption(order.id).catch(() => {});
  await recordAffiliateReward(order.id).catch(() => {});
  await grantPurchaseSpinForOrder(order.id).catch(() => {});

  await writeAuditLog({
    actorId: "sepay_webhook",
    source: "web_admin",
    action: "payment.sepay_verified",
    details: { ticket_code: order.ticket_code, amount, txRef, gateway: tx.gateway, sepayId: tx.id },
  });

  const partnerName = (order.partners as unknown as { brand_name?: string } | null)?.brand_name ?? null;

  await notifyOrderPaidTelegram({
    id: order.id,
    ticket_code: order.ticket_code,
    customer_name: order.customer_name,
    customer_email: order.customer_email,
    customer_phone: order.customer_phone,
    total_amount: requiredAmount,
    status: "paid_processing",
    partner_name: partnerName,
    commission_amount: Number(order.commission_amount ?? 0),
    items: (order.order_items ?? []).map((i) => ({
      product_name_snapshot: i.product_name_snapshot,
      variant_name_snapshot: i.variant_name_snapshot,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
    })),
  });

  return NextResponse.json({ success: true, verified: order.ticket_code });
}
