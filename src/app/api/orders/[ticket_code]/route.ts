import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

export async function GET(_req: Request, ctx: { params: Promise<{ ticket_code: string }> }) {
  const ticketCode = (await ctx.params).ticket_code.trim().toUpperCase();
  if (!ticketCode) return NextResponse.json({ error: "Thiếu mã ticket." }, { status: 400 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, payment_method, created_at, updated_at, order_items(*)",
    )
    .eq("ticket_code", ticketCode)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }

  const { data: settingsRows } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
  const map = Object.fromEntries((settingsRows ?? []).map((r) => [r.key, r.value]));
  const vietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };
  const company: CompanyConfig = { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) };

  const { order_items, ...rest } = order;
  return NextResponse.json({
    order: { ...rest, total_amount: Number(rest.total_amount), items: order_items ?? [] },
    vietqr,
    company,
  });
}
