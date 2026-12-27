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
} from "lucide-react";
import type { Product } from "@/types/catalog";
import { minVariant } from "@/lib/catalog";
import { formatVND } from "@/lib/format";
import { DEFAULT_HERO_SLIDES, HERO_THEME_META, type HeroSlideItem } from "@/lib/hero";
import { ProductThumb } from "./product-thumb";

export function HeroSlider({
  products = [],
  slides = DEFAULT_HERO_SLIDES,
}: {
  products?: Product[];
  slides?: HeroSlideItem[];
}) {
  const safeSlides = slides.length > 0 ? slides : DEFAULT_HERO_SLIDES;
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

  const isPaused = userPaused || hovered || reducedMotion || safeSlides.length <= 1;

  useEffect(() => {
    if (isPaused) return;
    const t = setInterval(() => setIndex((n) => (n + 1) % safeSlides.length), 6000);
    return () => clearInterval(t);
  }, [isPaused, safeSlides.length]);

  const productBySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.slug, p);
    return map;
  }, [products]);

  const safeIndex = index % safeSlides.length;
  const active = safeSlides[safeIndex];
  const themeMeta = HERO_THEME_META[active.theme] ?? HERO_THEME_META.indigo;
  const prev = () => setIndex((n) => (n - 1 + safeSlides.length) % safeSlides.length);
  const next = () => setIndex((n) => (n + 1) % safeSlides.length);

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
        style={{ backgroundImage: themeMeta.glow }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative grid min-h-[340px] grid-cols-[minmax(0,1fr)] items-center gap-6 p-6 sm:min-h-[360px] sm:p-9 lg:min-h-[390px] lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:gap-10 lg:px-12 lg:py-10">
        {/* Left column: strictly concise 2-3 lines + CTA, controls pushed completely outside text */}
        <div className="flex min-w-0 flex-col justify-between gap-6">
          <div key={active.id} className="space-y-3.5 transition-opacity duration-200">
            <h1 className="whitespace-pre-line text-balance text-2xl font-extrabold leading-[1.14] tracking-tight text-white sm:text-4xl lg:text-[2.5rem]">
              {active.title}
            </h1>
            <p className="line-clamp-2 max-w-md text-sm leading-relaxed text-white/75 sm:text-[15px]">
              {active.sub}
            </p>
            <div className="pt-1">
              <Link
                href={active.href}
                className="group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-foreground shadow-sm transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[oklch(0.19_0.028_268)]"
              >
                {active.cta}
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
          </div>

          {/* Dedicated control bar outside text area */}
          {safeSlides.length > 1 && (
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
                {safeSlides.map((s, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Slide ${idx + 1}: ${s.cta}`}
                      onClick={() => setIndex(idx)}
                      className="group relative flex h-6 w-7 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
          )}
        </div>

        {/* Right column: refined product showcase card stack */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
          {active.slots.map((slot, sIdx) => {
            const matched = slot.slug ? productBySlug.get(slot.slug) : undefined;
            const href = matched ? `/san-pham/${matched.slug}` : slot.fallbackHref;
            const lowest = matched && matched.variants.length > 0 ? minVariant(matched) : null;
            const priceText = lowest ? formatVND(lowest.sale_price) : slot.fallbackTag;
            const displayName = matched?.name ?? slot.label;

            return (
              <Link
                key={`${slot.slug}-${sIdx}`}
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
                    className={`grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold ring-1 ring-inset ${themeMeta.markCls}`}
                    aria-hidden="true"
                  >
                    {(displayName || "?").charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{displayName}</p>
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
                      <Sparkles className="size-3.5" aria-hidden /> {priceText}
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
