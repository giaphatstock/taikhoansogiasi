import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { DEFAULT_PAY2S, type Pay2SConfig } from "@/lib/pay2s";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company", "sepay", "pay2s"]);
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));

  return NextResponse.json({
    vietqr: { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) },
    company: { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) },
    sepay: { api_key: "", ...((map.sepay as { api_key?: string } | undefined) ?? {}) },
    pay2s: { ...DEFAULT_PAY2S, ...(map.pay2s as Partial<Pay2SConfig> | undefined) },
  });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    vietqr?: VietQRConfig;
    company?: CompanyConfig;
    sepay?: { api_key: string };
    pay2s?: Pay2SConfig;
  };
  const admin = createAdminClient();

  if (body.vietqr) {
    await admin.from("app_settings").upsert({ key: "vietqr", value: body.vietqr });
  }
  if (body.company) {
    await admin.from("app_settings").upsert({ key: "company", value: body.company });
  }
  if (body.sepay) {
    await admin.from("app_settings").upsert({ key: "sepay", value: body.sepay });
  }
  if (body.pay2s) {
    await admin.from("app_settings").upsert({ key: "pay2s", value: body.pay2s });
  }

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "settings.update",
    details: { keys: Object.keys(body) },
  });
  return NextResponse.json({ ok: true });
}
