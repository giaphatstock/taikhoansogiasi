import { NextResponse } from "next/server";
import { minVariant } from "@/lib/catalog";
import { searchProductsDb } from "@/lib/db/catalog";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 1) return NextResponse.json({ results: [] });

  const matched = await searchProductsDb(q);
  const results = matched.slice(0, 6).map((p) => {
    const v = minVariant(p);
    return {
      slug: p.slug,
      name: p.name,
      price: v.sale_price,
      original: v.original_price,
      thumbnail_url: p.thumbnail_url,
    };
  });

  return NextResponse.json({ results });
}
