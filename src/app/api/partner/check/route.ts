import { NextResponse } from "next/server";
import { resolveActivePartnerOwner } from "@/lib/db/partner-owners";

/**
 * Returns true on a partner deployment when the signed-in user is one of the assigned owners
 * of THIS specific partner store. Always false on the main store.
 */
export async function GET() {
  if (!process.env.NEXT_PUBLIC_PARTNER_SLUG || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ isPartner: false });
  }
  const resolved = await resolveActivePartnerOwner();
  return NextResponse.json({ isPartner: !("error" in resolved) });
}
