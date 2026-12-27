import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const [{ data: partners }, { data: profiles }, { data: orders }, { data: payouts }] = await Promise.all([
    admin.from("partners").select("*").order("created_at", { ascending: false }),
    admin.from("profiles").select("id, email, full_name"),
    admin.from("orders").select("partner_id, commission_amount, status").not("partner_id", "is", null),
    admin
      .from("payout_requests")
      .select("*, partners(brand_name, slug)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const emailById = new Map((profiles ?? []).map((p) => [p.id, p.email ?? ""]));

  const partnerRows = (partners ?? []).map((pt) => {
    const pOrders = (orders ?? []).filter((o) => o.partner_id === pt.id);
    const earned = pOrders
      .filter((o) => o.status === "paid_processing" || o.status === "completed")
      .reduce((s, o) => s + Number(o.commission_amount), 0);
    const pPayouts = (payouts ?? []).filter((r) => r.partner_id === pt.id);
    const pending = pPayouts.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.amount), 0);
    const approved = pPayouts.filter((r) => r.status === "approved").reduce((s, r) => s + Number(r.amount), 0);
    return {
      ...pt,
      markup_percent: Number(pt.markup_percent),
      owner_email: pt.user_id ? emailById.get(pt.user_id) ?? "" : "",
      stats: { earned, pending, approved, available: Math.max(0, earned - pending - approved), orderCount: pOrders.length },
    };
  });

  const payoutRows = (payouts ?? []).map((r) => ({
    ...r,
    amount: Number(r.amount),
    partner_name: (r.partners as unknown as { brand_name?: string } | null)?.brand_name ?? "",
    partner_slug: (r.partners as unknown as { slug?: string } | null)?.slug ?? "",
  }));

  return NextResponse.json({ partners: partnerRows, payouts: payoutRows });
}

export async function POST(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    slug?: string;
    brand_name?: string;
    owner_email?: string;
    markup_percent?: number;
  };
  const slug = (body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9-_]/g, "");
  const brandName = (body.brand_name ?? "").trim();
  if (!slug || !brandName) return NextResponse.json({ error: "Slug và Tên cửa hàng là bắt buộc." }, { status: 400 });

  const admin = createAdminClient();
  let userId: string | null = null;
  if (body.owner_email?.trim()) {
    const { data: prof } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", body.owner_email.trim())
      .maybeSingle();
    if (!prof) {
      return NextResponse.json({ error: `Không tìm thấy tài khoản với email "${body.owner_email}". Hãy bảo đối tác đăng ký tài khoản trước.` }, { status: 400 });
    }
    userId = prof.id;
  }

  const markup = Math.max(0, Math.min(100, Number(body.markup_percent) || 0));
  const { data, error } = await admin
    .from("partners")
    .insert({ slug, brand_name: brandName, user_id: userId, markup_percent: markup, is_active: true })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  revalidateTag("partner", { expire: 0 });
  await writeAuditLog({ actorId: auth.actor.id, source: "web_admin", action: "partner.create", details: { slug, brandName } });
  return NextResponse.json({ partner: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    payoutId?: string;
    payoutStatus?: "approved" | "rejected";
    partnerId?: string;
    owner_email?: string;
    is_active?: boolean;
  };

  const admin = createAdminClient();

  if (body.payoutId && body.payoutStatus) {
    const { error } = await admin
      .from("payout_requests")
      .update({ status: body.payoutStatus, processed_at: new Date().toISOString() })
      .eq("id", body.payoutId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await writeAuditLog({
      actorId: auth.actor.id,
      source: "web_admin",
      action: `payout.${body.payoutStatus}`,
      details: { payoutId: body.payoutId },
    });
    return NextResponse.json({ ok: true });
  }

  if (body.partnerId) {
    const update: Record<string, unknown> = {};
    if (body.is_active !== undefined) update.is_active = body.is_active;
    if (body.owner_email !== undefined) {
      if (!body.owner_email.trim()) {
        update.user_id = null;
      } else {
        const { data: prof } = await admin
          .from("profiles")
          .select("id")
          .ilike("email", body.owner_email.trim())
          .maybeSingle();
        if (!prof) return NextResponse.json({ error: "Không tìm thấy email tài khoản này." }, { status: 400 });
        update.user_id = prof.id;
      }
    }
    const { error } = await admin.from("partners").update(update).eq("id", body.partnerId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    revalidateTag("partner", { expire: 0 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
}
