"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-hot/10 text-hot">
        <AlertTriangle className="size-7" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Không thể tải nội dung</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Kết nối đến máy chủ bị gián đoạn hoặc dữ liệu tạm thời chưa sẵn sàng. Bạn có thể thử tải lại trang.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-200 hover:opacity-90"
        >
          <RotateCcw className="size-4" aria-hidden /> Thử lại
        </button>
        <Link
          href="/"
          className="inline-flex items-center rounded-xl border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition-opacity duration-200 hover:opacity-85"
        >
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
