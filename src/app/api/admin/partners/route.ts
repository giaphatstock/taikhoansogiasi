import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPartnerOwnersMap, mergeOwnerIds, savePartnerOwnersMap } from "@/lib/db/partner-owners";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const [{ data: partners }, { data: profiles }, { data: orders }, { data: payouts }, ownersMap] = await Promise.all([
    admin.from("partners").select("*").order("created_at", { ascending: false }),
    admin.from("profiles").select("id, email, full_name"),
    admin.from("orders").select("partner_id, commission_amount, status").not("partner_id", "is", null),
    admin
      .from("payout_requests")
      .select("*, partners(brand_name, slug)")
      .order("created_at", { ascending: false })
      .limit(100),
    loadPartnerOwnersMap(),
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
    const ownerIds = mergeOwnerIds(pt.user_id, ownersMap[pt.id]);
    const owners = ownerIds.map((id) => ({ id, email: emailById.get(id) ?? id }));
    return {
      ...pt,
      markup_percent: Number(pt.markup_percent),
      owner_email: owners.map((o) => o.email).join(", "),
      owners,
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
    remove_owner_id?: string;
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
    const [{ data: existing }, ownersMap] = await Promise.all([
      admin.from("partners").select("id, user_id").eq("id", body.partnerId).maybeSingle(),
      loadPartnerOwnersMap(),
    ]);
    if (!existing) return NextResponse.json({ error: "Không tìm thấy đối tác." }, { status: 404 });

    const currentIds = mergeOwnerIds(existing.user_id, ownersMap[existing.id]);

    if (body.remove_owner_id) {
      const nextIds = currentIds.filter((id) => id !== body.remove_owner_id);
      const nextPrimary = nextIds[0] ?? null;
      await admin.from("partners").update({ user_id: nextPrimary }).eq("id", existing.id);
      ownersMap[existing.id] = nextIds;
      await savePartnerOwnersMap(ownersMap);
      revalidateTag("partner", { expire: 0 });
      return NextResponse.json({ ok: true });
    }

    if (body.owner_email !== undefined && body.owner_email.trim()) {
      const { data: prof } = await admin
        .from("profiles")
        .select("id")
        .ilike("email", body.owner_email.trim())
        .maybeSingle();
      if (!prof) return NextResponse.json({ error: "Không tìm thấy email tài khoản này." }, { status: 400 });

      const nextIds = mergeOwnerIds(existing.user_id || prof.id, [...currentIds, prof.id]);
      if (!existing.user_id) {
        await admin.from("partners").update({ user_id: prof.id }).eq("id", existing.id);
      }
      ownersMap[existing.id] = nextIds;
      await savePartnerOwnersMap(ownersMap);
      revalidateTag("partner", { expire: 0 });
      return NextResponse.json({ ok: true });
    }

    if (body.is_active !== undefined) {
      const { error } = await admin.from("partners").update({ is_active: body.is_active }).eq("id", existing.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      revalidateTag("partner", { expire: 0 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
}
