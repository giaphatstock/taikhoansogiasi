import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { notifyPayoutRequestTelegram } from "@/lib/telegram/notify";

function generatePayoutCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  return `RT-${y}${m}${d}-${rand}`;
}

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }

  const sb = await createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const admin = createAdminClient();
  let { data: partner } = await admin.from("partners").select("*").eq("user_id", userData.user.id).maybeSingle();
  if (!partner) {
    const { data: profile } = await admin.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
    const activeSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
    if (profile?.role === "super_admin" && activeSlug) {
      const res = await admin.from("partners").select("*").eq("slug", activeSlug).maybeSingle();
      partner = res.data;
    }
  }
  if (!partner) return NextResponse.json({ error: "Không tìm thấy tài khoản đối tác." }, { status: 403 });

  const body = (await req.json()) as {
    amount?: number;
    bank_name?: string;
    account_no?: string;
    account_name?: string;
    note?: string;
  };

  const amount = Math.round(Number(body.amount) || 0);
  const bankName = (body.bank_name ?? "").trim();
  const accountNo = (body.account_no ?? "").trim();
  const accountName = (body.account_name ?? "").trim();
  const note = (body.note ?? "").trim() || null;

  if (amount < 10000) return NextResponse.json({ error: "Số tiền rút tối thiểu là 10.000đ." }, { status: 400 });
  if (!bankName || !accountNo || !accountName) {
    return NextResponse.json({ error: "Vui lòng nhập đầy đủ Ngân hàng, Số tài khoản và Tên chủ tài khoản." }, { status: 400 });
  }

  // Recompute available balance on server to prevent over-withdrawal
  const [{ data: orders }, { data: payouts }] = await Promise.all([
    admin.from("orders").select("commission_amount, status").eq("partner_id", partner.id),
    admin.from("payout_requests").select("amount, status").eq("partner_id", partner.id),
  ]);

  const earned = (orders ?? [])
    .filter((o) => o.status === "paid_processing" || o.status === "completed")
    .reduce((s, o) => s + Number(o.commission_amount), 0);
  const used = (payouts ?? [])
    .filter((p) => p.status === "pending" || p.status === "approved")
    .reduce((s, p) => s + Number(p.amount), 0);
  const available = Math.max(0, earned - used);

  if (amount > available) {
    return NextResponse.json({ error: `Số dư khả dụng không đủ (hiện có ${available.toLocaleString("vi-VN")}đ).` }, { status: 400 });
  }

  const requestCode = generatePayoutCode();
  const { data: created, error } = await admin
    .from("payout_requests")
    .insert({
      request_code: requestCode,
      partner_id: partner.id,
      amount,
      bank_name: bankName,
      account_no: accountNo,
      account_name: accountName,
      note,
      status: "pending",
    })
    .select("*")
    .single();

  if (error || !created) return NextResponse.json({ error: error?.message ?? "Không thể tạo yêu cầu rút tiền." }, { status: 500 });

  await writeAuditLog({
    actorId: userData.user.id,
    source: "web_admin",
    action: "payout.request",
    details: { requestCode, partnerId: partner.id, amount, bankName, accountNo },
  });

  await notifyPayoutRequestTelegram({
    id: created.id,
    request_code: created.request_code,
    partner_name: partner.brand_name,
    partner_slug: partner.slug,
    amount,
    bank_name: bankName,
    account_no: accountNo,
    account_name: accountName,
    note,
  });

  return NextResponse.json({ payout: created }, { status: 201 });
}
