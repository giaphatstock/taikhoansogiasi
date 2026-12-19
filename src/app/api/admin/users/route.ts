import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/components/auth/auth-provider";

const VALID_ROLES: Role[] = ["super_admin", "admin", "staff", "customer"];

export async function GET() {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ users: data ?? [] });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as { id?: string; role?: Role };
  if (!body.id || !body.role || !VALID_ROLES.includes(body.role)) {
    return NextResponse.json({ error: "Dữ liệu phân quyền không hợp lệ." }, { status: 400 });
  }
  if (body.id === auth.actor.id && body.role !== "super_admin") {
    return NextResponse.json({ error: "Không thể tự hạ quyền của chính mình." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ role: body.role }).eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "user.role_change",
    details: { targetUserId: body.id, newRole: body.role },
  });
  return NextResponse.json({ ok: true });
}
