import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";

async function resolveMyPartner() {
  const sb = await createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) return { error: "Vui lòng đăng nhập.", status: 401 as const };

  const admin = createAdminClient();
  const { data: owned } = await admin.from("partners").select("*").eq("user_id", userData.user.id).maybeSingle();
  if (owned) return { user: userData.user, partner: owned };

  // Allow super_admin to inspect/test the active partner deployment
  const { data: profile } = await admin.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
  const activeSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
  if (profile?.role === "super_admin" && activeSlug) {
    const { data: bySlug } = await admin.from("partners").select("*").eq("slug", activeSlug).maybeSingle();
    if (bySlug) return { user: userData.user, partner: bySlug };
  }

  return {
    error: "Tài khoản của bạn chưa được gán làm Đối tác. Vui lòng liên hệ Admin để kích hoạt.",
    status: 403 as const,
  };
}

export async function GET() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }
  const resolved = await resolveMyPartner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const admin = createAdminClient();
  const [{ data: orders }, { data: payouts }] = await Promise.all([
    admin
      .from("orders")
      .select("id, ticket_code, customer_name, customer_email, base_amount, total_amount, commission_amount, status, created_at")
      .eq("partner_id", resolved.partner.id)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("payout_requests")
      .select("*")
      .eq("partner_id", resolved.partner.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const orderList = (orders ?? []).map((o) => ({
    ...o,
    base_amount: Number(o.base_amount),
    total_amount: Number(o.total_amount),
    commission_amount: Number(o.commission_amount),
  }));
  const payoutList = (payouts ?? []).map((p) => ({ ...p, amount: Number(p.amount) }));

  const earned = orderList
    .filter((o) => o.status === "paid_processing" || o.status === "completed")
    .reduce((s, o) => s + o.commission_amount, 0);
  const pendingPayout = payoutList.filter((p) => p.status === "pending").reduce((s, p) => s + p.amount, 0);
  const paidOut = payoutList.filter((p) => p.status === "approved").reduce((s, p) => s + p.amount, 0);
  const available = Math.max(0, earned - pendingPayout - paidOut);

  return NextResponse.json({
    partner: { ...resolved.partner, markup_percent: Number(resolved.partner.markup_percent) },
    balance: { earned, pendingPayout, paidOut, available },
    orders: orderList,
    payouts: payoutList,
  });
}

export async function PATCH(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }
  const resolved = await resolveMyPartner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const body = (await req.json()) as {
    markup_percent?: number;
    brand_name?: string;
    zalo_phone?: string;
    zalo_url?: string;
  };

  const markup = Math.max(0, Math.min(100, Math.round((Number(body.markup_percent ?? resolved.partner.markup_percent) || 0) * 100) / 100));
  const brandName = (body.brand_name ?? resolved.partner.brand_name).trim();
  if (!brandName) return NextResponse.json({ error: "Tên thương hiệu không được để trống." }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin
    .from("partners")
    .update({
      markup_percent: markup,
      brand_name: brandName,
      zalo_phone: (body.zalo_phone ?? "").trim() || null,
      zalo_url: (body.zalo_url ?? "").trim() || null,
    })
    .eq("id", resolved.partner.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actorId: resolved.user.id,
    source: "web_admin",
    action: "partner.update_markup",
    details: { partnerId: resolved.partner.id, slug: resolved.partner.slug, markup_percent: markup },
  });

  revalidateTag("partner", { expire: 0 });
  revalidateTag("catalog", { expire: 0 });
  revalidatePath("/", "layout");

  return NextResponse.json({ ok: true, markup_percent: markup });
}
