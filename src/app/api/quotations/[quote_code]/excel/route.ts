import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveQuotationBranding } from "@/lib/db/quotation-meta";
import { generateQuotationExcel } from "@/lib/quotation/excel";
import type { Quotation } from "@/types/quotation";

export async function GET(_req: Request, ctx: { params: Promise<{ quote_code: string }> }) {
  const code = decodeURIComponent((await ctx.params).quote_code).trim().toUpperCase();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: q } = await admin.from("quotations").select("*").eq("quote_code", code).maybeSingle();
  if (!q) return NextResponse.json({ error: "Không tìm thấy báo giá." }, { status: 404 });

  const { company, vietqr } = await resolveQuotationBranding(code);

  const buf = await generateQuotationExcel(q as unknown as Quotation, company, vietqr);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${q.quote_code}.xlsx"`,
    },
  });
}
