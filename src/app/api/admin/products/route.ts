import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

function bustCatalogCache() {
  revalidateTag("catalog", { expire: 0 });
  revalidatePath("/", "layout");
}

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const [{ data: categories }, { data: products }] = await Promise.all([
    admin.from("categories").select("*").order("sort_order", { ascending: true }),
    admin.from("products").select("*, product_variants(*)").order("created_at", { ascending: false }),
  ]);

  const mapped = (products ?? []).map((p) => ({
    ...p,
    variants: [...(p.product_variants ?? [])]
      .map((v) => ({ ...v, original_price: Number(v.original_price), sale_price: Number(v.sale_price) }))
      .sort((a, b) => a.sort_order - b.sort_order),
  }));

  return NextResponse.json({ categories: categories ?? [], products: mapped });
}

interface VariantInput {
  id?: string;
  name: string;
  original_price: number;
  sale_price: number;
  warranty_policy?: string;
  stock_status?: "in_stock" | "low_stock" | "out_of_stock";
}

interface ProductBody {
  id?: string;
  category_id?: string | null;
  name: string;
  slug: string;
  short_description?: string;
  description?: string;
  thumbnail_url?: string | null;
  badge?: string | null;
  is_featured?: boolean;
  is_active?: boolean;
  variants?: VariantInput[];
}

export async function POST(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as ProductBody;
  if (!body.name?.trim() || !body.slug?.trim()) {
    return NextResponse.json({ error: "Tên và slug sản phẩm là bắt buộc." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: prod, error } = await admin
    .from("products")
    .insert({
      category_id: body.category_id || null,
      name: body.name.trim(),
      slug: body.slug.trim().toLowerCase(),
      short_description: body.short_description ?? "",
      description: body.description ?? "",
      thumbnail_url: body.thumbnail_url || null,
      badge: body.badge || null,
      is_featured: Boolean(body.is_featured),
      is_active: body.is_active !== false,
    })
    .select("*")
    .single();

  if (error || !prod) {
    return NextResponse.json({ error: error?.message ?? "Không thể tạo sản phẩm." }, { status: 400 });
  }

  const variants = body.variants ?? [];
  if (variants.length > 0) {
    await admin.from("product_variants").insert(
      variants.map((v, idx) => ({
        product_id: prod.id,
        name: v.name.trim(),
        original_price: Math.max(0, Number(v.original_price) || 0),
        sale_price: Math.max(0, Number(v.sale_price) || 0),
        warranty_policy: v.warranty_policy ?? "Bảo hành trọn thời gian sử dụng.",
        stock_status: v.stock_status ?? "in_stock",
        sort_order: idx + 1,
      })),
    );
  }

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "product.create",
    details: { productId: prod.id, name: prod.name },
  });

  bustCatalogCache();
  return NextResponse.json({ product: prod }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as {
    bulkVariants?: {
      id: string;
      sale_price: number;
      original_price?: number;
      stock_status?: string;
      warranty_policy?: string;
    }[];
    product?: ProductBody;
  };
  const admin = createAdminClient();

  if (Array.isArray(body.bulkVariants) && body.bulkVariants.length > 0) {
    for (const v of body.bulkVariants) {
      const update: Record<string, unknown> = { sale_price: Math.max(0, Number(v.sale_price) || 0) };
      if (v.original_price !== undefined) update.original_price = Math.max(0, Number(v.original_price) || 0);
      if (v.stock_status) update.stock_status = v.stock_status;
      if (v.warranty_policy !== undefined) update.warranty_policy = v.warranty_policy;
      await admin.from("product_variants").update(update).eq("id", v.id);
    }
    await writeAuditLog({
      actorId: auth.actor.id,
      source: "web_admin",
      action: "variants.bulk_update",
      details: { count: body.bulkVariants.length },
    });
    bustCatalogCache();
    return NextResponse.json({ ok: true, updated: body.bulkVariants.length });
  }

  if (body.product?.id) {
    const p = body.product;
    const { error } = await admin
      .from("products")
      .update({
        category_id: p.category_id || null,
        name: p.name.trim(),
        slug: p.slug.trim().toLowerCase(),
        short_description: p.short_description ?? "",
        description: p.description ?? "",
        thumbnail_url: p.thumbnail_url || null,
        badge: p.badge || null,
        is_featured: Boolean(p.is_featured),
        is_active: p.is_active !== false,
      })
      .eq("id", p.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (Array.isArray(p.variants)) {
      const keepIds = p.variants.map((v) => v.id).filter(Boolean) as string[];
      if (keepIds.length > 0) {
        await admin.from("product_variants").delete().eq("product_id", p.id).not("id", "in", `(${keepIds.join(",")})`);
      } else {
        await admin.from("product_variants").delete().eq("product_id", p.id);
      }

      for (let i = 0; i < p.variants.length; i++) {
        const v = p.variants[i];
        const row = {
          product_id: p.id,
          name: v.name.trim(),
          original_price: Math.max(0, Number(v.original_price) || 0),
          sale_price: Math.max(0, Number(v.sale_price) || 0),
          warranty_policy: v.warranty_policy ?? "Bảo hành trọn thời gian sử dụng.",
          stock_status: v.stock_status ?? "in_stock",
          sort_order: i + 1,
        };
        if (v.id) {
          await admin.from("product_variants").update(row).eq("id", v.id);
        } else {
          await admin.from("product_variants").insert(row);
        }
      }
    }

    await writeAuditLog({
      actorId: auth.actor.id,
      source: "web_admin",
      action: "product.update",
      details: { productId: p.id, name: p.name },
    });
    bustCatalogCache();
    bustCatalogCache();
  return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Payload không hợp lệ." }, { status: 400 });
}

export async function DELETE(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id sản phẩm." }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin.from("products").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "product.delete",
    details: { productId: id },
  });
  bustCatalogCache();
  return NextResponse.json({ ok: true });
}
