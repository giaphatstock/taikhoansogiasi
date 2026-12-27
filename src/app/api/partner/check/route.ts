import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Only returns true on a partner deployment when the signed-in user is the assigned owner
 * of THIS specific partner store. Always false on the main store.
 */
export async function GET() {
  const activeSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
  if (!activeSlug || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ isPartner: false });
  }

  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return NextResponse.json({ isPartner: false });

  const admin = createAdminClient();
  const { data: partner } = await admin
    .from("partners")
    .select("id")
    .eq("slug", activeSlug)
    .eq("user_id", data.user.id)
    .maybeSingle();

  return NextResponse.json({ isPartner: Boolean(partner) });
}
