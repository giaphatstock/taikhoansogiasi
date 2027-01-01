import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { notifyOrderPaidTelegram } from "@/lib/telegram/notify";
import { recordCouponRedemption } from "@/lib/db/coupons";
import { recordAffiliateReward } from "@/lib/db/affiliate";
import { grantPurchaseSpinForOrder } from "@/lib/db/lucky-wheel";
import { extractTicketCandidates, loadPay2SAndBankConfig, safeEqual } from "@/lib/pay2s";
import { formatVND } from "@/lib/format";

interface Pay2STransaction {
  id?: string | number;
  gateway?: string;
  transactionDate?: string;
  transactionNumber?: string;
  accountNumber?: string;
  content?: string;
  transferType?: string;
  transferAmount?: number;
  checksum?: string;
}

interface Pay2SWebhookBody {
  transactions?: Pay2STransaction[];
}

/**
 * Pay2S Bank Transaction Webhook (auto-confirms payment only when real money arrives).
 * Auth header: `Authorization: Bearer <webhook_token>`
 * Must return HTTP 200 `{ "success": true }` so Pay2S does not retry.
 */
export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ success: false, error: "Server misconfigured" }, { status: 503 });
  }

  const { pay2s } = await loadPay2SAndBankConfig();
  if (!pay2s.webhook_token) {
    return NextResponse.json({ success: false, error: "Pay2S webhook token chưa được cấu hình" }, { status: 503 });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token || !safeEqual(token, pay2s.webhook_token)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: Pay2SWebhookBody;
  try {
    body = (await req.json()) as Pay2SWebhookBody;
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const transactions = Array.isArray(body.transactions) ? body.transactions : [];
  const admin = createAdminClient();
  let matchedCount = 0;

  for (const tx of transactions) {
    const type = String(tx.transferType ?? "").toUpperCase();
    const amount = Number(tx.transferAmount ?? 0);
    const content = String(tx.content ?? "");

    // Only accept incoming bank transfers with positive amount
    if (type !== "IN" || amount <= 0 || !content) continue;

    const candidates = extractTicketCandidates(content);
    if (candidates.length === 0) continue;

    const { data: order } = await admin
      .from("orders")
      .select("id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, order_items(*)")
      .in("ticket_code", candidates)
      .eq("status", "pending_payment")
      .maybeSingle();

    if (!order) continue;

    const requiredAmount = Number(order.total_amount);
    const txRef = tx.transactionNumber || String(tx.id ?? "");
    const txNote = `Pay2S (${tx.gateway || "Bank"} #${txRef}) nhận ${formatVND(amount)} lúc ${tx.transactionDate || new Date().toISOString()}`;

    // Reject underpayment — flag in admin_note without approving
    if (amount < requiredAmount) {
      await admin
        .from("orders")
        .update({ admin_note: `[CHUYỂN THIẾU] ${txNote} — Cần ${formatVND(requiredAmount)}` })
        .eq("id", order.id);
      continue;
    }

    // Exact or overpaid: atomically move pending_payment -> paid_processing
    const { data: updated } = await admin
      .from("orders")
      .update({ status: "paid_processing", admin_note: `[AUTO-VERIFIED] ${txNote}` })
      .eq("id", order.id)
      .eq("status", "pending_payment")
      .select("id")
      .maybeSingle();

    if (!updated) continue;
    matchedCount++;

    await recordCouponRedemption(order.id).catch(() => {});
    await recordAffiliateReward(order.id).catch(() => {});
    await grantPurchaseSpinForOrder(order.id).catch(() => {});

    await writeAuditLog({
      actorId: "pay2s_webhook",
      source: "web_admin",
      action: "payment.pay2s_verified",
      details: { ticket_code: order.ticket_code, amount, txRef, gateway: tx.gateway },
    });

    await notifyOrderPaidTelegram({
      id: order.id,
      ticket_code: order.ticket_code,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      customer_phone: order.customer_phone,
      total_amount: requiredAmount,
      status: "paid_processing",
      items: (order.order_items ?? []).map((i) => ({
        product_name_snapshot: i.product_name_snapshot,
        variant_name_snapshot: i.variant_name_snapshot,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
      })),
    });
  }

  return NextResponse.json({ success: true, matched: matchedCount });
}
