import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { getActivePartner } from "@/lib/partner";
import { TicketClient } from "@/components/checkout/ticket-client";
import type { Order } from "@/types/order";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ticket_code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Ticket ${(await params).ticket_code}` };
}

export default async function TicketPage({ params }: Props) {
  const code = decodeURIComponent((await params).ticket_code).trim().toUpperCase();

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Chưa cấu hình máy chủ</h1>
        <p className="mt-2 text-sm text-muted-foreground">Thiếu biến môi trường SUPABASE_SERVICE_ROLE_KEY.</p>
      </div>
    );
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select(
      "id, ticket_code, user_id, customer_name, customer_email, customer_phone, total_amount, status, payment_method, admin_note, created_at, updated_at, order_items(*)",
    )
    .eq("ticket_code", code)
    .maybeSingle();

  if (!order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold">Không tìm thấy Ticket</h1>
        <p className="mt-2 text-sm text-muted-foreground">Mã Ticket “{code}” không tồn tại trong hệ thống.</p>
        <Link href="/tra-cuu" className="mt-6 inline-block rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground">
          Tra cứu đơn hàng khác
        </Link>
      </div>
    );
  }

  const [{ data: settingsRows }, partner] = await Promise.all([
    admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]),
    getActivePartner(),
  ]);
  const map = Object.fromEntries((settingsRows ?? []).map((r) => [r.key, r.value]));
  const vietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };
  const baseCompany: CompanyConfig = { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) };
  const company: CompanyConfig = partner
    ? {
        ...baseCompany,
        name: partner.brand_name,
        zalo: partner.zalo_phone || baseCompany.zalo,
        zalo_url: partner.zalo_url || baseCompany.zalo_url,
      }
    : baseCompany;

  const { order_items, ...rest } = order;
  const formatted: Order = {
    ...rest,
    total_amount: Number(rest.total_amount),
    items: (order_items ?? []).map((i) => ({ ...i, unit_price: Number(i.unit_price) })),
  };

  return <TicketClient initialOrder={formatted} vietqr={vietqr} company={company} />;
}
