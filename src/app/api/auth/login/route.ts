import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

function currentSiteSlug(): string {
  return (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase() || "main";
}

/**
 * Site-isolated login: accounts registered on one storefront cannot sign in on another storefront.
 */
export async function POST(req: Request) {
  let body: { email?: string; password?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !password) {
    return NextResponse.json({ error: "Vui lòng nhập đầy đủ email và mật khẩu." }, { status: 400 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const siteSlug = currentSiteSlug();
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, site_slug, role")
    .ilike("email", email)
    .maybeSingle();

  // Strictly block cross-site login
  const accountSite = (profile?.site_slug || "main").toLowerCase();
  if (profile && accountSite !== siteSlug) {
    return NextResponse.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401 });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return NextResponse.json(
      {
        error: error.message.toLowerCase().includes("invalid")
          ? "Email hoặc mật khẩu không đúng."
          : error.message,
      },
      { status: 401 },
    );
  }

  return NextResponse.json({ ok: true });
}
