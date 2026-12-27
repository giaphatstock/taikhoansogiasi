"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Tv,
  Palette,
} from "lucide-react";
import type { Product } from "@/types/catalog";
import { minVariant } from "@/lib/catalog";
import { formatVND } from "@/lib/format";
import { ProductThumb } from "./product-thumb";

interface ShowcaseSlot {
  slug: string;
  label: string;
  meta: string;
  mark: string;
  markCls: string;
  fallbackHref: string;
  fallbackTag: string;
}

interface SlideDef {
  id: string;
  title: string;
  sub: string;
  href: string;
  cta: string;
  glow: string;
  accentDot: string;
  icon: "ai" | "media" | "design";
  slots: ShowcaseSlot[];
}

const SLIDES: SlideDef[] = [
  {
    id: "ai",
    title: "ChatGPT, Gemini, Claude\nchính hãng, kích hoạt nhanh",
    sub: "Tài khoản AI tốc độ cao, giá sỉ minh bạch. Giao nhanh 24 giờ, bảo hành trọn gói.",
    href: "/danh-muc/ai",
    cta: "Xem gói AI",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.14 272 / 0.35), transparent 70%)",
    accentDot: "bg-indigo-400",
    icon: "ai",
    slots: [
      {
        slug: "chatgpt-plus",
        label: "ChatGPT Plus",
        meta: "GPT-4o · Bảo hành 1 đổi 1",
        mark: "G",
        markCls: "bg-emerald-500/20 text-emerald-200 ring-emerald-400/30",
        fallbackHref: "/danh-muc/ai",
        fallbackTag: "Bán chạy",
      },
      {
        slug: "gemini-pro",
        label: "Gemini Pro",
        meta: "Google AI · Dung lượng lớn",
        mark: "✦",
        markCls: "bg-sky-500/20 text-sky-200 ring-sky-400/30",
        fallbackHref: "/danh-muc/ai",
        fallbackTag: "Phổ biến",
      },
      {
        slug: "claude-pro",
        label: "Claude Pro",
        meta: "Phân tích & viết chuyên sâu",
        mark: "C",
        markCls: "bg-amber-500/20 text-amber-200 ring-amber-400/30",
        fallbackHref: "/danh-muc/ai",
        fallbackTag: "Theo yêu cầu",
      },
    ],
  },
  {
    id: "media",
    title: "Netflix, YouTube Premium\nxem mượt, không quảng cáo",
    sub: "Profile riêng 4K Ultra HD, ổn định xuyên suốt, bảo hành 1 đổi 1.",
    href: "/danh-muc/giai-tri",
    cta: "Khám phá giải trí",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.15 24 / 0.32), transparent 70%)",
    accentDot: "bg-rose-400",
    icon: "media",
    slots: [
      {
        slug: "netflix-premium",
        label: "Netflix Premium",
        meta: "4K UHD · Profile riêng",
        mark: "N",
        markCls: "bg-rose-500/20 text-rose-200 ring-rose-400/30",
        fallbackHref: "/danh-muc/giai-tri",
        fallbackTag: "4K UHD",
      },
      {
        slug: "youtube-premium",
        label: "YouTube Premium",
        meta: "Không quảng cáo + Music",
        mark: "▶",
        markCls: "bg-red-500/20 text-red-200 ring-red-400/30",
        fallbackHref: "/danh-muc/giai-tri",
        fallbackTag: "Chính chủ",
      },
      {
        slug: "spotify-premium",
        label: "Spotify Premium",
        meta: "Nhạc chất lượng cao, offline",
        mark: "♫",
        markCls: "bg-emerald-500/20 text-emerald-200 ring-emerald-400/30",
        fallbackHref: "/danh-muc/am-nhac",
        fallbackTag: "Lossless",
      },
    ],
  },
  {
    id: "design",
    title: "Canva Pro, CapCut, Adobe\nsáng tạo không giới hạn",
    sub: "Bản quyền đầy đủ, kích hoạt chính chủ, hỗ trợ cài đặt miễn phí.",
    href: "/danh-muc/thiet-ke",
    cta: "Xem công cụ thiết kế",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.12 195 / 0.32), transparent 70%)",
    accentDot: "bg-teal-400",
    icon: "design",
    slots: [
      {
        slug: "canva-pro",
        label: "Canva Pro",
        meta: "Kho mẫu & Brand Kit đầy đủ",
        mark: "Cv",
        markCls: "bg-cyan-500/20 text-cyan-200 ring-cyan-400/30",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Chính chủ",
      },
      {
        slug: "capcut-pro",
        label: "CapCut Pro",
        meta: "Xuất 4K, hiệu ứng không giới hạn",
        mark: "Cc",
        markCls: "bg-slate-400/20 text-slate-100 ring-slate-300/30",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Dựng video",
      },
      {
        slug: "adobe-creative-cloud",
        label: "Adobe Creative",
        meta: "Photoshop, Premiere, Illustrator",
        mark: "Ai",
        markCls: "bg-orange-500/20 text-orange-200 ring-orange-400/30",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Bản quyền",
      },
    ],
  },
];

function SlideCategoryIcon({ kind }: { kind: SlideDef["icon"] }) {
  if (kind === "media") return <Tv className="size-3.5" aria-hidden />;
  if (kind === "design") return <Palette className="size-3.5" aria-hidden />;
  return <Sparkles className="size-3.5" aria-hidden />;
}

export function HeroSlider({ products = [] }: { products?: Product[] }) {
  const [index, setIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const isPaused = userPaused || hovered || reducedMotion;

  useEffect(() => {
    if (isPaused) return;
    const t = setInterval(() => setIndex((n) => (n + 1) % SLIDES.length), 6000);
    return () => clearInterval(t);
  }, [isPaused]);

  const productBySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.slug, p);
    return map;
  }, [products]);

  const active = SLIDES[index];
  const prev = () => setIndex((n) => (n - 1 + SLIDES.length) % SLIDES.length);
  const next = () => setIndex((n) => (n + 1) % SLIDES.length);

  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-[oklch(0.19_0.028_268)] text-white shadow-[0_22px_50px_-24px_oklch(0.22_0.06_268/0.38)] ring-1 ring-inset ring-white/10"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-roledescription="carousel"
      aria-label="Banner nổi bật"
    >
      {/* Subtle controlled atmospheric glow — no harsh neon wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{ backgroundImage: active.glow }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative grid min-h-[340px] grid-cols-[minmax(0,1fr)] items-center gap-6 p-6 sm:min-h-[360px] sm:p-9 lg:min-h-[390px] lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:gap-10 lg:px-12 lg:py-10">
        {/* Left column: strictly concise 2-3 lines + CTA, controls pushed completely outside text */}
        <div className="flex min-w-0 flex-col justify-between gap-6">
          <div
            key={active.id}
            className="space-y-3.5 transition-opacity duration-200"
          >
            <h1 className="whitespace-pre-line text-balance text-2xl font-extrabold leading-[1.14] tracking-tight text-white sm:text-4xl lg:text-[2.5rem]">
              {active.title}
            </h1>
            <p className="line-clamp-2 max-w-md text-sm leading-relaxed text-white/75 sm:text-[15px]">
              {active.sub}
            </p>
            <div className="pt-1">
              <Link
                href={active.href}
                className="group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-foreground shadow-sm transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[oklch(0.20_0.025_268)]"
              >
                {active.cta}
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
          </div>

          {/* Dedicated control bar outside text area */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Slide trước"
                onClick={prev}
                className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/10 text-white transition-transform duration-150 hover:bg-white/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Slide sau"
                onClick={next}
                className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/10 text-white transition-transform duration-150 hover:bg-white/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={userPaused ? "Tiếp tục chuyển slide" : "Tạm dừng chuyển slide"}
                aria-pressed={userPaused}
                onClick={() => setUserPaused((p) => !p)}
                className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/10 text-white transition-transform duration-150 hover:bg-white/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {userPaused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
              </button>
            </div>

            <div className="flex items-center gap-2 pl-1" role="tablist" aria-label="Chọn slide">
              {SLIDES.map((s, idx) => {
                const isActive = idx === index;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Slide ${idx + 1}: ${s.cta}`}
                    onClick={() => setIndex(idx)}
                    className="group relative flex h-6 w-7 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full"
                  >
                    <span
                      className={`block h-1.5 w-full origin-center rounded-full bg-white transition-[transform,opacity] duration-200 ${
                        isActive ? "scale-x-100 opacity-100" : "scale-x-[0.35] opacity-40 group-hover:opacity-70"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right column: refined product showcase card stack */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
          {active.slots.map((slot) => {
            const matched = productBySlug.get(slot.slug);
            const href = matched ? `/san-pham/${matched.slug}` : slot.fallbackHref;
            const lowest = matched ? minVariant(matched) : null;
            const priceText = lowest ? formatVND(lowest.sale_price) : slot.fallbackTag;

            return (
              <Link
                key={slot.slug}
                href={href}
                className="group flex min-w-0 w-full items-center gap-3 rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-3 backdrop-blur-md transition-[transform,opacity] duration-200 hover:-translate-y-0.5 hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:gap-3.5 sm:px-4 sm:py-3.5"
              >
                {matched?.thumbnail_url ? (
                  <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-xs ring-1 ring-inset ring-white/25">
                    <ProductThumb
                      name={matched.name}
                      seed={matched.slug}
                      imageUrl={matched.thumbnail_url}
                      fit="contain"
                      priority
                      sizes="44px"
                      className="size-full"
                    />
                  </span>
                ) : (
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold ring-1 ring-inset ${slot.markCls}`}
                    aria-hidden="true"
                  >
                    {slot.mark}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{matched?.name ?? slot.label}</p>
                  <p className="truncate text-xs text-white/65">{slot.meta}</p>
                </div>
                <div className="shrink-0 text-right">
                  {lowest ? (
                    <>
                      <span className="block text-[10px] font-medium text-white/55">Chỉ từ</span>
                      <span className="block text-sm font-bold text-white tabular-nums">{priceText}</span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90">
                      <SlideCategoryIcon kind={active.icon} /> {priceText}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
