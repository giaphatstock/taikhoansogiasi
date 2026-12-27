import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveSiteSlug } from "@/lib/coupons";
import { normalizeReferralCode, REFERRAL_CODE_RE } from "@/lib/affiliate";
import { extractClientIp, findAffiliateByCode, getAffiliateConfig, isSelfReferralFraud } from "@/lib/db/affiliate";

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ valid: false, error: "Hệ thống chưa sẵn sàng." }, { status: 503 });
  }

  let body: { code?: string; email?: string; phone?: string; device_id?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ valid: false, error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const code = normalizeReferralCode(body.code);
  if (!REFERRAL_CODE_RE.test(code)) {
    return NextResponse.json({ valid: false, error: "Mã giới thiệu không hợp lệ." });
  }

  const siteSlug = getActiveSiteSlug();
  const config = await getAffiliateConfig(siteSlug);
  if (!config.enabled) {
    return NextResponse.json({ valid: false, error: "Chương trình giới thiệu hiện đang tạm đóng." });
  }

  const referrer = await findAffiliateByCode(siteSlug, code);
  if (!referrer) {
    return NextResponse.json({ valid: false, error: "Mã giới thiệu không tồn tại tại cửa hàng này." });
  }

  let currentUserId: string | null = null;
  try {
    const sb = await createClient();
    const { data } = await sb.auth.getUser();
    currentUserId = data.user?.id ?? null;
  } catch {
    /* guest */
  }

  const buyerEmail = (body.email ?? "").trim().toLowerCase();
  const buyerIp = extractClientIp(req);
  const buyerDeviceId = (body.device_id ?? "").trim() || null;

  if (
    isSelfReferralFraud(referrer, {
      userId: currentUserId,
      email: buyerEmail,
      ip: buyerIp,
      deviceId: buyerDeviceId,
      phone: body.phone,
    })
  ) {
    return NextResponse.json({
      valid: false,
      error: "Không áp dụng hoa hồng khi tự tạo tài khoản hoặc mua từ cùng thiết bị/IP với người giới thiệu.",
    });
  }

  return NextResponse.json({
    valid: true,
    code: referrer.code,
    referrer_name: referrer.full_name,
  });
}
