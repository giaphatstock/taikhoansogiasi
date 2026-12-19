import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { generateQuotationPdf } from "@/lib/quotation/pdf";
import type { Quotation } from "@/types/quotation";

export async function GET(_req: Request, ctx: { params: Promise<{ quote_code: string }> }) {
  const code = decodeURIComponent((await ctx.params).quote_code).trim().toUpperCase();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: q } = await admin.from("quotations").select("*").eq("quote_code", code).maybeSingle();
  if (!q) return NextResponse.json({ error: "Không tìm thấy báo giá." }, { status: 404 });

  const { data: settings } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
  const map = Object.fromEntries((settings ?? []).map((r) => [r.key, r.value]));
  const vietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };
  const company: CompanyConfig = { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) };

  const bytes = await generateQuotationPdf(q as unknown as Quotation, company, vietqr);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${q.quote_code}.pdf"`,
    },
  });
}
