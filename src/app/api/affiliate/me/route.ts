import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveSiteSlug } from "@/lib/coupons";
import { generateAffiliatePayoutCode, type AffiliatePayout } from "@/lib/affiliate";
import {
  computeAffiliateBalance,
  extractClientIp,
  getAffiliateConfig,
  getOrCreateAffiliateProfile,
  loadAllAffiliateEarnings,
  loadAllAffiliatePayouts,
  saveAllAffiliatePayouts,
} from "@/lib/db/affiliate";

export async function GET(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }

  const sb = await createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để sử dụng Affiliate." }, { status: 401 });
  }

  const siteSlug = getActiveSiteSlug();
  const clientIp = extractClientIp(req);
  const deviceId = req.headers.get("x-device-id")?.trim() || null;
  const fpHash = req.headers.get("x-fp-hash")?.trim() || null;
  const admin = createAdminClient();
  const [{ data: prof }, config, earnings, payouts] = await Promise.all([
    admin.from("profiles").select("full_name, email").eq("id", userData.user.id).maybeSingle(),
    getAffiliateConfig(siteSlug),
    loadAllAffiliateEarnings(),
    loadAllAffiliatePayouts(),
  ]);

  const email = prof?.email || userData.user.email || "";
  const fullName = prof?.full_name || email;
  const profile = await getOrCreateAffiliateProfile({
    siteSlug,
    userId: userData.user.id,
    email,
    fullName,
    ip: clientIp,
    deviceId,
    fpHash,
  });

  const { earned, pendingPayout, paidOut, available, myEarnings, myPayouts } = computeAffiliateBalance(
    userData.user.id,
    siteSlug,
    earnings,
    payouts,
  );

  return NextResponse.json({
    site_slug: siteSlug,
    config,
    profile,
    balance: { earned, pendingPayout, paidOut, available },
    earnings: myEarnings,
    payouts: myPayouts,
  });
}

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }

  const sb = await createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = (await req.json()) as {
    amount?: number;
    bank_name?: string;
    account_no?: string;
    account_name?: string;
    note?: string;
  };

  const siteSlug = getActiveSiteSlug();
  const [config, earnings, payouts] = await Promise.all([
    getAffiliateConfig(siteSlug),
    loadAllAffiliateEarnings(),
    loadAllAffiliatePayouts(),
  ]);

  const amount = Math.round(Number(body.amount) || 0);
  const bankName = (body.bank_name ?? "").trim();
  const accountNo = (body.account_no ?? "").trim();
  const accountName = (body.account_name ?? "").trim().toUpperCase();
  const note = (body.note ?? "").trim() || null;

  if (amount < config.min_payout) {
    return NextResponse.json(
      { error: `Số tiền rút tối thiểu là ${config.min_payout.toLocaleString("vi-VN")}đ.` },
      { status: 400 },
    );
  }
  if (!bankName || !accountNo || !accountName) {
    return NextResponse.json(
      { error: "Vui lòng nhập đầy đủ Ngân hàng, Số tài khoản và Tên chủ tài khoản." },
      { status: 400 },
    );
  }

  const { available } = computeAffiliateBalance(userData.user.id, siteSlug, earnings, payouts);
  if (amount > available) {
    return NextResponse.json(
      { error: `Số dư Affiliate khả dụng không đủ (hiện có ${available.toLocaleString("vi-VN")}đ).` },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: prof } = await admin.from("profiles").select("full_name, email").eq("id", userData.user.id).maybeSingle();
  const email = prof?.email || userData.user.email || "";
  const fullName = prof?.full_name || email;

  const created: AffiliatePayout = {
    id: crypto.randomUUID(),
    request_code: generateAffiliatePayoutCode(),
    site_slug: siteSlug,
    user_id: userData.user.id,
    email,
    full_name: fullName,
    amount,
    bank_name: bankName,
    account_no: accountNo,
    account_name: accountName,
    note,
    status: "pending",
    created_at: new Date().toISOString(),
    processed_at: null,
  };

  const { error } = await saveAllAffiliatePayouts([created, ...payouts]);
  if (error) return NextResponse.json({ error }, { status: 500 });

  return NextResponse.json({ payout: created }, { status: 201 });
}
