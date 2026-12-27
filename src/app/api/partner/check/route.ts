import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Returns whether the signed-in user owns a partner store (or is super_admin on a partner deployment). */
export async function GET() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ isPartner: false });
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return NextResponse.json({ isPartner: false });

  const admin = createAdminClient();
  const { data: owned } = await admin.from("partners").select("id").eq("user_id", data.user.id).maybeSingle();
  if (owned) return NextResponse.json({ isPartner: true });

  const activeSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim();
  if (activeSlug) {
    const { data: prof } = await admin.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
    if (prof?.role === "super_admin") return NextResponse.json({ isPartner: true });
  }
  return NextResponse.json({ isPartner: false });
}
