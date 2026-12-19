import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/components/auth/auth-provider";

export interface AuthActor {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
}

export async function getCurrentActor(): Promise<AuthActor | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    full_name: profile.full_name,
    role: profile.role as Role,
  };
}

export async function requireRole(allowed: Role[]): Promise<{ actor: AuthActor } | { error: string; status: number }> {
  const actor = await getCurrentActor();
  if (!actor) return { error: "Bạn cần đăng nhập.", status: 401 };
  if (!allowed.includes(actor.role)) return { error: "Bạn không có quyền thực hiện thao tác này.", status: 403 };
  return { actor };
}

export async function writeAuditLog(params: {
  actorId: string;
  source: "web_admin" | "telegram";
  action: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_id: params.actorId,
      actor_source: params.source,
      action: params.action,
      details: params.details ?? {},
    });
  } catch {
    /* non-blocking audit log */
  }
}
