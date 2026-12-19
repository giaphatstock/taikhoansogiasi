import type { Metadata } from "next";
import { getProducts } from "@/lib/catalog";
import { removeDiacritics } from "@/lib/format";
import { ProductGrid } from "@/components/store/sections";

export const metadata: Metadata = { title: "Tìm kiếm" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim();
  const nq = removeDiacritics(q);
  const items = nq ? getProducts().filter((p) => removeDiacritics(`${p.name} ${p.short_description}`).includes(nq)) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight">
        {q ? <>Kết quả cho “{q}”</> : "Nhập từ khóa để tìm kiếm"}
      </h1>
      {q && (items.length ? <ProductGrid products={items} /> : <p className="text-muted-foreground">Không tìm thấy sản phẩm phù hợp.</p>)}
    </div>
  );
}
