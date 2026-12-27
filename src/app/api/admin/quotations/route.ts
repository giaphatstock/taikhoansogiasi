import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateCode } from "@/lib/vietqr";
import { getQuotationType, type QuotationItem, type QuotationType } from "@/types/quotation";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data, error } = await admin.from("quotations").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    quotations: (data ?? []).map((q) => ({
      ...q,
      quote_type: getQuotationType({ quote_code: String(q.quote_code ?? "") }),
      total_amount: Number(q.total_amount),
      discount_amount: Number(q.discount_amount),
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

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
      ? "Bảng giá tài khoản số & phần mềm bản quyền"
      : "Báo giá tài khoản số & phần mềm bản quyền";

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
      created_by: auth.actor.id,
    })
    .select("*")
    .single();

  if (error || !data) return NextResponse.json({ error: error?.message ?? "Không thể tạo báo giá." }, { status: 400 });

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "quotation.create",
    details: { quoteCode, quoteType, customerName, total },
  });

  return NextResponse.json(
    { quotation: { ...data, quote_type: quoteType } },
    { status: 201 },
  );
}

export async function DELETE(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id báo giá." }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin.from("quotations").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
