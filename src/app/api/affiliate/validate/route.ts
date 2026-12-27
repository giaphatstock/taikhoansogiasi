import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveSiteSlug } from "@/lib/coupons";
import { normalizeReferralCode, REFERRAL_CODE_RE } from "@/lib/affiliate";
import { extractClientIp, findAffiliateByCode, getAffiliateConfig, isSelfReferralFraud } from "@/lib/db/affiliate";
import { evaluateFraudRisk, loadUserSignalsMap, type RawClientFingerprint } from "@/lib/anti-fraud";

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ valid: false, error: "Hệ thống chưa sẵn sàng." }, { status: 503 });
  }

  let body: { code?: string; email?: string; phone?: string; device_id?: string; fp?: RawClientFingerprint };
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
  const [config, referrer, signalsMap] = await Promise.all([
    getAffiliateConfig(siteSlug),
    findAffiliateByCode(siteSlug, code),
    loadUserSignalsMap(),
  ]);
  if (!config.enabled) {
    return NextResponse.json({ valid: false, error: "Chương trình giới thiệu hiện đang tạm đóng." });
  }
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
  const buyerDeviceId = (body.fp?.device_id ?? body.device_id ?? "").trim() || null;
  const buyerFpHash = (body.fp?.fp_hash ?? "").trim() || null;

  const risk = evaluateFraudRisk({ req, email: buyerEmail, phone: body.phone, fp: body.fp });
  if (
    risk.blockAllReward ||
    isSelfReferralFraud(
      referrer,
      {
        userId: currentUserId,
        email: buyerEmail,
        ip: buyerIp,
        deviceId: buyerDeviceId,
        fpHash: buyerFpHash,
        phone: body.phone,
      },
      signalsMap,
    )
  ) {
    return NextResponse.json({
      valid: false,
      error: "Mã giới thiệu không áp dụng cho phiên mua hàng này theo quy định chống gian lận của hệ thống.",
    });
  }

  return NextResponse.json({
    valid: true,
    code: referrer.code,
    referrer_name: referrer.full_name,
  });
}
