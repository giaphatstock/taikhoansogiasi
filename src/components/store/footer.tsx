import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { fetchCategories } from "@/lib/db/catalog";
import { getActivePartner } from "@/lib/partner";
import { SITE } from "@/lib/site";

export async function Footer() {
  const [cats, partner] = await Promise.all([fetchCategories(), getActivePartner()]);
  const brandName = partner?.brand_name || SITE.name;
  const zaloPhone = partner?.zalo_phone || SITE.zaloPhone;
  const zaloUrl = partner?.zalo_url || SITE.zaloUrl;
  return (
    <footer className="mt-20 border-t bg-foreground text-background/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
        <div className="lg:col-span-2">
          <p className="text-lg font-extrabold tracking-tight text-background">{brandName}</p>
          <p className="mt-3 max-w-md text-sm leading-6">
            {partner
              ? "Nền tảng cung cấp tài khoản số, phần mềm bản quyền, AI & giải trí uy tín. Giao nhanh trong vòng 24 giờ, bảo hành rõ ràng, hỗ trợ tận tâm."
              : "Nền tảng cung cấp tài khoản số, phần mềm bản quyền, AI & giải trí giá sỉ. Giao nhanh trong vòng 24 giờ, bảo hành rõ ràng, hỗ trợ tận tâm."}
          </p>
          <a
            href={zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground transition hover:opacity-90"
          >
            <MessageCircle className="size-4" /> Zalo {zaloPhone}
          </a>
        </div>
        <div>
          <p className="text-sm font-semibold text-background">Danh mục</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {cats.map((c) => (
              <li key={c.id}>
                <Link href={`/danh-muc/${c.slug}`} className="transition hover:text-background">{c.name}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-background">Hỗ trợ</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/tra-cuu" className="transition hover:text-background">Tra cứu đơn hàng</Link></li>
            <li><Link href="/dang-nhap" className="transition hover:text-background">Đăng nhập</Link></li>
            <li><a href={SITE.zaloUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-background">Liên hệ Zalo</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-background/50">
        © {new Date().getFullYear()} {brandName}. Đã đăng ký bản quyền.
      </div>
    </footer>
  );
}
