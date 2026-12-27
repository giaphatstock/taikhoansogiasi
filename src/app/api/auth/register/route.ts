import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractClientIp } from "@/lib/db/affiliate";
import { recordUserSignals, type RawClientFingerprint } from "@/lib/anti-fraud";

function currentSiteSlug(): string {
  return (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase() || "main";
}

/**
 * Server-side registration bound to the current site_slug (`main` or partner slug).
 * Prevents Supabase Free tier email rate limits and enforces site account isolation.
 */
export async function POST(req: Request) {
  let body: { email?: string; password?: string; fullName?: string; fp?: RawClientFingerprint };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const fullName = (body.fullName ?? "").trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Email không hợp lệ." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Mật khẩu tối thiểu 6 ký tự." }, { status: 400 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const siteSlug = currentSiteSlug();
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName || email.split("@")[0],
      site_slug: siteSlug,
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already") || msg.includes("registered")) {
      return NextResponse.json({ error: "Email này đã được sử dụng. Vui lòng dùng email khác hoặc Đăng nhập." }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Ensure profiles.site_slug is set & capture anti-fraud fingerprint right at registration
  if (data.user?.id) {
    await Promise.all([
      admin.from("profiles").update({ site_slug: siteSlug }).eq("id", data.user.id),
      recordUserSignals({
        userId: data.user.id,
        email,
        ip: extractClientIp(req),
        deviceId: body.fp?.device_id,
        fpHash: body.fp?.fp_hash,
      }).catch(() => {}),
    ]);
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
