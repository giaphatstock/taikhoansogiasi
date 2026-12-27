import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/components/auth/auth-provider";

export interface AuthActor {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
}

/**
 * Per-render memoized actor lookup (React cache dedupes calls within one server render only).
 * fast=true  -> verifies the JWT locally via getClaims() (project uses asymmetric ES256 keys); use for reads.
 * fast=false -> getUser() round-trip to Supabase Auth; keep for sensitive operations.
 */
export const getCurrentActor = cache(async (fast: boolean = false): Promise<AuthActor | null> => {
  const supabase = await createClient();
  let id: string | undefined;
  let email = "";
  if (fast) {
    const { data } = await supabase.auth.getClaims();
    id = data?.claims?.sub as string | undefined;
    email = (data?.claims?.email as string | undefined) ?? "";
  } else {
    const { data } = await supabase.auth.getUser();
    id = data.user?.id;
    email = data.user?.email ?? "";
  }
  if (!id) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", id)
    .maybeSingle();
  if (!profile) return null;
  return { id, email, full_name: profile.full_name, role: profile.role as Role };
});
export async function requireRole(allowed: Role[], opts: { fast?: boolean } = {}): Promise<{ actor: AuthActor } | { error: string; status: number }> {
  const actor = await getCurrentActor(Boolean(opts.fast));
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
