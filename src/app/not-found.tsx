import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        <SearchX className="size-7" aria-hidden />
      </span>
      <p className="mt-4 text-xs font-semibold tracking-wider text-muted-foreground uppercase">404</p>
      <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Không tìm thấy trang</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Đường dẫn có thể đã thay đổi hoặc sản phẩm hiện không còn kinh doanh.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-200 hover:opacity-90"
      >
        <ArrowLeft className="size-4" aria-hidden /> Quay về trang chủ
      </Link>
    </div>
  );
}
