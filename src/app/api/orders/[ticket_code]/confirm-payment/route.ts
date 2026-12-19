import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyOrderPaidTelegram } from "@/lib/telegram/notify";

export async function POST(_req: Request, ctx: { params: Promise<{ ticket_code: string }> }) {
  const ticketCode = (await ctx.params).ticket_code.trim().toUpperCase();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from("orders")
    .select("id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, order_items(*)")
    .eq("ticket_code", ticketCode)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }

  if (order.status === "pending_payment") {
    const { error: upErr } = await admin
      .from("orders")
      .update({ status: "paid_processing" })
      .eq("id", order.id)
      .eq("status", "pending_payment");

    if (upErr) {
      return NextResponse.json({ error: "Không thể cập nhật trạng thái đơn hàng." }, { status: 500 });
    }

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

  return NextResponse.json({ ok: true, status: order.status === "pending_payment" ? "paid_processing" : order.status });
}
