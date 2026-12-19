import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  let body: { ticket_code?: string; email?: string };
  try {
    body = (await req.json()) as { ticket_code?: string; email?: string };
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const ticketCode = (body.ticket_code ?? "").trim().toUpperCase();
  const email = (body.email ?? "").trim().toLowerCase();
  if (!ticketCode || !email) {
    return NextResponse.json({ error: "Vui lòng nhập đầy đủ Mã Ticket và Email." }, { status: 400 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Hệ thống chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, payment_method, created_at, updated_at, order_items(*)",
    )
    .eq("ticket_code", ticketCode)
    .ilike("customer_email", email)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Không tìm thấy đơn hàng khớp với Mã Ticket và Email này." }, { status: 404 });
  }

  const { order_items, ...rest } = order;
  return NextResponse.json({
    order: { ...rest, total_amount: Number(rest.total_amount), items: order_items ?? [] },
  });
}
