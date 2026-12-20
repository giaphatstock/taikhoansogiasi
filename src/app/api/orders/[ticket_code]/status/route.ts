import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Lightweight status polling endpoint used by the VietQR / Pay2S payment page. */
export async function GET(_req: Request, ctx: { params: Promise<{ ticket_code: string }> }) {
  const code = decodeURIComponent((await ctx.params).ticket_code).trim().toUpperCase();
  if (!code || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ status: null }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data } = await admin.from("orders").select("status").eq("ticket_code", code).maybeSingle();
  if (!data) return NextResponse.json({ status: null }, { status: 404 });

  return NextResponse.json({ status: data.status }, { headers: { "Cache-Control": "no-store" } });
}
