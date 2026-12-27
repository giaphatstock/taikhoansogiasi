"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Gift, X } from "lucide-react";
import { formatVND } from "@/lib/format";

interface NoticePayload {
  show: boolean;
  site_slug?: string;
  brand?: string;
  title?: string;
  body?: string;
  bonus?: number;
  percent?: number;
  updated_at?: string;
}

const SKIP_PREFIXES = ["/admin", "/doi-tac", "/dang-nhap", "/dang-ky", "/bao-gia"];
const COOLDOWN_MS = 5 * 60 * 1000; // 5 phút

function noticeStorageKey(data: NoticePayload): string {
  return `tksgs.notice.ts.${data.site_slug ?? "main"}.${data.updated_at ?? "v1"}`;
}

function isWithinCooldown(data: NoticePayload): boolean {
  try {
    const raw = window.localStorage.getItem(noticeStorageKey(data));
    if (!raw) return false;
    const lastTs = Number(raw);
    if (!Number.isFinite(lastTs)) return false;
    return Date.now() - lastTs < COOLDOWN_MS;
  } catch {
    return false;
  }
}

function markDismissedNow(data: NoticePayload): void {
  try {
    window.localStorage.setItem(noticeStorageKey(data), String(Date.now()));
  } catch {
    /* storage unavailable */
  }
}

export function WelcomeNotice() {
  const pathname = usePathname();
  const [notice, setNotice] = useState<NoticePayload | null>(null);
  const [open, setOpen] = useState(false);

  const shouldSkip = SKIP_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (shouldSkip) return;
    let active = true;
    fetch("/api/affiliate/notice", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: NoticePayload | null) => {
        if (!active || !data?.show) return;
        if (isWithinCooldown(data)) return;
        setNotice(data);
        setOpen(true);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [shouldSkip, pathname]);

  function dismiss() {
    if (notice) markDismissedNow(notice);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (notice) markDismissedNow(notice);
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, notice]);

  if (!notice || !open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-notice-title"
    >
      <div
        onClick={dismiss}
        className="absolute inset-0 bg-foreground/50 backdrop-blur-[2px] transition-opacity duration-200"
      />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border bg-card shadow-pop transition-[transform,opacity] duration-200">
        <div className="relative bg-[oklch(0.19_0.028_268)] px-6 py-5 text-white">
          <button
            type="button"
            onClick={dismiss}
            aria-label="Đóng thông báo"
            className="absolute right-4 top-4 grid size-8 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="size-4" aria-hidden />
          </button>
          <div className="flex items-center gap-3 pr-8">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15 text-white ring-1 ring-inset ring-white/20">
              <Gift className="size-5" aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">{notice.brand}</p>
              <h2 id="welcome-notice-title" className="text-lg font-extrabold leading-snug text-white">
                {notice.title}
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          {(typeof notice.bonus === "number" || typeof notice.percent === "number") && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-brand/20 bg-brand-soft/75 p-3.5 text-center">
                <p className="text-[11px] font-semibold text-muted-foreground">Đơn đầu tiên</p>
                <p className="mt-0.5 text-lg font-extrabold text-brand tabular-nums">
                  +{formatVND(notice.bonus ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-success/25 bg-success/10 p-3.5 text-center">
                <p className="text-[11px] font-semibold text-muted-foreground">Từ đơn thứ 2</p>
                <p className="mt-0.5 text-lg font-extrabold text-success tabular-nums">
                  +{notice.percent ?? 0}% / đơn
                </p>
              </div>
            </div>
          )}

          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{notice.body}</p>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={dismiss}
              className="rounded-xl border px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Đã hiểu
            </button>
            <Link
              href="/affiliate"
              onClick={dismiss}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Vào mục Affiliate <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
