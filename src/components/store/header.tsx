import Link from "next/link";
import { KeyRound } from "lucide-react";
import { fetchCategories } from "@/lib/db/catalog";
import { getActivePartner } from "@/lib/partner";
import { SITE } from "@/lib/site";
import { SearchBox } from "./search-box";
import { HeaderActions } from "./header-actions";
import { CategoryIcon } from "./category-icon";

export async function Header() {
  const [cats, partner] = await Promise.all([fetchCategories(), getActivePartner()]);
  const brandTitle = partner?.brand_name || "HỆ THỐNG TÀI KHOẢN SỐ";
  const brandSub = partner ? "ĐẠI LÝ CHÍNH THỨC" : "GIÁ SỈ";
  return (
    <header className="sticky top-0 z-40 border-b bg-card/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 lg:gap-8 lg:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl" aria-label={partner?.brand_name || SITE.name}>
          <span className="grid size-10 place-items-center rounded-xl bg-brand text-brand-foreground shadow-card">
            <KeyRound className="size-5" aria-hidden />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[13px] font-extrabold tracking-tight">{brandTitle}</span>
            <span className="block text-[11px] font-semibold tracking-[0.2em] text-brand">{brandSub}</span>
          </span>
        </Link>
        <SearchBox className="hidden flex-1 md:block lg:max-w-xl" />
        <div className="ml-auto">
          <HeaderActions />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-3 md:hidden">
        <SearchBox />
      </div>
      <nav aria-label="Danh mục" className="border-t bg-card/60">
        <ul className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-1.5 lg:px-6">
          {cats.map((c) => (
            <li key={c.id} className="shrink-0">
              <Link
                href={`/danh-muc/${c.slug}`}
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition hover:bg-brand-soft hover:text-brand"
              >
                <CategoryIcon name={c.icon} className="size-4" /> {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
