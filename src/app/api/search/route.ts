import { NextResponse } from "next/server";
import { getProducts, minVariant } from "@/lib/catalog";
import { removeDiacritics } from "@/lib/format";

export function GET(req: Request) {
  const q = removeDiacritics(new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 1) return NextResponse.json({ results: [] });

  const results = getProducts()
    .filter((p) => removeDiacritics(`${p.name} ${p.short_description}`).includes(q))
    .slice(0, 6)
    .map((p) => {
      const v = minVariant(p);
      return { slug: p.slug, name: p.name, price: v.sale_price, original: v.original_price };
    });

  return NextResponse.json({ results });
}
