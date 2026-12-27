import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { generateCode } from "@/lib/vietqr";
import { applyMarkup, getProductMarkup, type PartnerSite } from "@/lib/partner";
import { resolveActivePartnerOwner } from "@/lib/db/partner-owners";
import {
  deleteQuotationOwnerMeta,
  loadQuotationOwnersMap,
  saveQuotationOwnerMeta,
} from "@/lib/db/quotation-meta";
import { getQuotationType, type QuotationItem, type QuotationType } from "@/types/quotation";

export async function GET() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }
  const resolved = await resolveActivePartnerOwner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const partner: PartnerSite = {
    id: resolved.partner.id,
    user_id: resolved.partner.user_id,
    slug: resolved.partner.slug,
    brand_name: resolved.partner.brand_name,
    zalo_phone: resolved.partner.zalo_phone,
    zalo_url: resolved.partner.zalo_url,
    markup_percent: Number(resolved.partner.markup_percent) || 0,
    product_markups: (resolved.partner.product_markups as Record<string, number> | null) ?? {},
    is_active: Boolean(resolved.partner.is_active),
  };

  const admin = createAdminClient();
  const [{ data: products }, { data: quotations }, ownersMap] = await Promise.all([
    admin.from("products").select("*, product_variants(*)").eq("is_active", true).order("created_at", { ascending: false }),
    admin.from("quotations").select("*").order("created_at", { ascending: false }).limit(200),
    loadQuotationOwnersMap(),
  ]);

  const mappedProducts = (products ?? []).map((p) => {
    const pct = getProductMarkup(partner, p.id);
    const variants = [...((p.product_variants ?? []) as {
      id: string;
      product_id: string;
      name: string;
      original_price: number;
      sale_price: number;
      warranty_policy: string;
      stock_status: string;
      sort_order: number;
    }[])]
      .map((v) => {
        const baseSale = Number(v.sale_price);
        const baseOrig = Number(v.original_price);
        return {
          ...v,
          original_price: pct > 0 ? applyMarkup(baseOrig, pct) : baseOrig,
          sale_price: pct > 0 ? applyMarkup(baseSale, pct) : baseSale,
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order);

    return { ...p, variants };
  });

  const partnerQuotations = (quotations ?? [])
    .filter((q) => ownersMap[String(q.quote_code ?? "").toUpperCase()]?.partner_slug === partner.slug)
    .map((q) => ({
      ...q,
      quote_type: getQuotationType({ quote_code: String(q.quote_code ?? "") }),
      total_amount: Number(q.total_amount),
      discount_amount: Number(q.discount_amount),
    }));

  return NextResponse.json({
    products: mappedProducts,
    quotations: partnerQuotations,
  });
}

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Server chưa cấu hình." }, { status: 503 });
  }
  const resolved = await resolveActivePartnerOwner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const body = (await req.json()) as {
    quote_type?: QuotationType;
    title?: string;
    customer_name?: string;
    customer_contact?: string;
    items?: QuotationItem[];
    discount_amount?: number;
    note?: string;
    valid_until?: string | null;
  };

  const quoteType: QuotationType = body.quote_type === "catalog" ? "catalog" : "customer";
  const rawCustomer = (body.customer_name ?? "").trim();
  const customerName = quoteType === "catalog" ? rawCustomer || "Bảng giá công khai" : rawCustomer;
  const items = Array.isArray(body.items) ? body.items.filter((i) => i.name?.trim()) : [];

  if (items.length === 0) {
    return NextResponse.json({ error: "Vui lòng chọn ít nhất 1 sản phẩm đang có hàng." }, { status: 400 });
  }
  if (quoteType === "customer" && !customerName) {
    return NextResponse.json({ error: "Vui lòng nhập tên khách hàng." }, { status: 400 });
  }

  const normalizedItems: QuotationItem[] = items.map((i) => ({
    ...(i.variant_id ? { variant_id: i.variant_id } : {}),
    name: i.name.trim(),
    variant: (i.variant ?? "").trim(),
    unit_price: Math.max(0, Number(i.unit_price) || 0),
    quantity: quoteType === "catalog" ? 1 : Math.max(1, Number(i.quantity) || 1),
  }));

  const subtotal = normalizedItems.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  const discount = quoteType === "catalog" ? 0 : Math.max(0, Number(body.discount_amount) || 0);
  const total = quoteType === "catalog" ? 0 : Math.max(0, subtotal - discount);
  const quoteCode = generateCode(quoteType === "catalog" ? "BGQC" : "BG");
  const defaultTitle =
    quoteType === "catalog"
      ? `Bảng giá dịch vụ số — ${resolved.partner.brand_name}`
      : `Báo giá dịch vụ số — ${resolved.partner.brand_name}`;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("quotations")
    .insert({
      quote_code: quoteCode,
      title: (body.title ?? "").trim() || defaultTitle,
      customer_name: customerName,
      customer_contact: (body.customer_contact ?? "").trim() || null,
      items_json: normalizedItems,
      total_amount: total,
      discount_amount: discount,
      note: (body.note ?? "").trim() || null,
      valid_until: body.valid_until || null,
      created_by: resolved.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Không thể tạo báo giá." }, { status: 400 });
  }

  const zaloPhone = (resolved.partner.zalo_phone || process.env.NEXT_PUBLIC_PARTNER_ZALO || "").trim();
  const zaloUrl =
    (resolved.partner.zalo_url || "").trim() || (zaloPhone ? `https://zalo.me/${zaloPhone}` : "");
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;

  await saveQuotationOwnerMeta(quoteCode, {
    partner_id: resolved.partner.id,
    partner_slug: resolved.partner.slug,
    brand_name: resolved.partner.brand_name,
    zalo: zaloPhone,
    zalo_url: zaloUrl,
    website: origin.replace(/^https?:\/\//, ""),
  });

  await writeAuditLog({
    actorId: resolved.user.id,
    source: "web_admin",
    action: "partner.quotation.create",
    details: { quoteCode, quoteType, partnerSlug: resolved.partner.slug, customerName, total },
  });

  return NextResponse.json({ quotation: { ...data, quote_type: quoteType } }, { status: 201 });
}

export async function DELETE(req: Request) {
  const resolved = await resolveActivePartnerOwner();
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id báo giá." }, { status: 400 });

  const admin = createAdminClient();
  const [{ data: q }, ownersMap] = await Promise.all([
    admin.from("quotations").select("id, quote_code").eq("id", id).maybeSingle(),
    loadQuotationOwnersMap(),
  ]);
  if (!q) return NextResponse.json({ error: "Không tìm thấy báo giá." }, { status: 404 });

  const owner = ownersMap[String(q.quote_code).toUpperCase()];
  if (!owner || owner.partner_slug !== resolved.partner.slug) {
    return NextResponse.json({ error: "Bạn không có quyền xóa báo giá này." }, { status: 403 });
  }

  const { error } = await admin.from("quotations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await deleteQuotationOwnerMeta(q.quote_code).catch(() => {});
  return NextResponse.json({ ok: true });
}
