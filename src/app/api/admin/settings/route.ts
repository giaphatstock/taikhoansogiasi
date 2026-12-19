import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));

  return NextResponse.json({
    vietqr: { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) },
    company: { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) },
  });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as { vietqr?: VietQRConfig; company?: CompanyConfig };
  const admin = createAdminClient();

  if (body.vietqr) {
    await admin.from("app_settings").upsert({ key: "vietqr", value: body.vietqr });
  }
  if (body.company) {
    await admin.from("app_settings").upsert({ key: "company", value: body.company });
  }

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "settings.update",
    details: { keys: Object.keys(body) },
  });
  return NextResponse.json({ ok: true });
}
