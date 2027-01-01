import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordCouponRedemption } from "@/lib/db/coupons";
import { recordAffiliateReward } from "@/lib/db/affiliate";
import { grantPurchaseSpinForOrder } from "@/lib/db/lucky-wheel";
import type { OrderStatus } from "@/types/order";

export async function GET(req: Request) {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  const admin = createAdminClient();
  let query = admin
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false })
    .limit(200);

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let orders = (data ?? []).map(({ order_items, ...rest }) => ({
    ...rest,
    total_amount: Number(rest.total_amount),
    items: ((order_items ?? []) as { unit_price: number; [key: string]: unknown }[]).map((i) => ({
      ...i,
      unit_price: Number(i.unit_price),
    })),
  }));

  if (q) {
    orders = orders.filter(
      (o) =>
        o.ticket_code.toLowerCase().includes(q) ||
        o.customer_email.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q),
    );
  }

  return NextResponse.json({ orders });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as { id?: string; status?: OrderStatus; admin_note?: string };
  if (!body.id) return NextResponse.json({ error: "Thiếu ID đơn hàng." }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (body.status) update.status = body.status;
  if (body.admin_note !== undefined) update.admin_note = body.admin_note;

  const admin = createAdminClient();
  const { error } = await admin.from("orders").update(update).eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (body.status === "paid_processing" || body.status === "completed") {
    await recordCouponRedemption(body.id).catch(() => {});
    await recordAffiliateReward(body.id).catch(() => {});
    await grantPurchaseSpinForOrder(body.id).catch(() => {});
  }

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "order.update",
    details: { orderId: body.id, ...update },
  });

  return NextResponse.json({ ok: true });
}
