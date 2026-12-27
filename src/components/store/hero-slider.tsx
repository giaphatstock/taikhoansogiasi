"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

const slides = [
  {
    eyebrow: "AI & Công cụ",
    title: "ChatGPT, Gemini, Claude\nchính hãng, kích hoạt nhanh",
    sub: "Nâng cấp tài khoản AI tốc độ cao. Giao nhanh trong 24 giờ, bảo hành trọn gói.",
    href: "/danh-muc/ai",
    cta: "Xem gói AI",
    bg: "from-[oklch(0.35_0.2_275)] via-[oklch(0.45_0.22_285)] to-[oklch(0.55_0.2_315)]",
  },
  {
    eyebrow: "Giải trí",
    title: "Netflix, YouTube Premium\nxem thả ga, không quảng cáo",
    sub: "Profile riêng, 4K Ultra HD, bảo hành 1 đổi 1.",
    href: "/danh-muc/giai-tri",
    cta: "Khám phá giải trí",
    bg: "from-[oklch(0.3_0.12_20)] via-[oklch(0.45_0.2_20)] to-[oklch(0.6_0.2_45)]",
  },
  {
    eyebrow: "Thiết kế & Làm việc",
    title: "Canva Pro, Adobe, CapCut\nsáng tạo không giới hạn",
    sub: "Chính chủ, bản quyền đầy đủ, hỗ trợ cài đặt miễn phí.",
    href: "/danh-muc/thiet-ke",
    cta: "Xem công cụ thiết kế",
    bg: "from-[oklch(0.35_0.12_200)] via-[oklch(0.5_0.15_190)] to-[oklch(0.62_0.17_165)]",
  },
];

export function HeroSlider() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 5500);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <section
      className="relative overflow-hidden rounded-3xl shadow-card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Banner nổi bật"
    >
      <div className="relative h-[280px] sm:h-[340px] lg:h-[400px]">
        {slides.map((s, idx) => (
          <div
            key={s.title}
            aria-hidden={idx !== i}
            className={`absolute inset-0 bg-gradient-to-br ${s.bg} transition-opacity duration-700 ${idx === i ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            <div className="absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-32 right-1/4 size-80 rounded-full bg-white/10 blur-3xl" />
            <div className="relative flex h-full max-w-2xl flex-col justify-center gap-4 px-6 text-white sm:px-12 lg:px-16">
              <span className="w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">{s.eyebrow}</span>
              <h1 className="whitespace-pre-line text-2xl font-extrabold leading-[1.15] tracking-tight sm:text-4xl lg:text-5xl">{s.title}</h1>
              <p className="max-w-md text-sm text-white/85 sm:text-base">{s.sub}</p>
              <Link
                href={s.href}
                tabIndex={idx === i ? 0 : -1}
                className="mt-1 inline-flex w-fit items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-foreground shadow-pop transition hover:gap-3"
              >
                {s.cta} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        ))}
      </div>

      <button aria-label="Slide trước" onClick={() => setI((i - 1 + slides.length) % slides.length)} className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/20 p-2 text-white backdrop-blur transition hover:bg-white/35 sm:block">
        <ChevronLeft className="size-5" />
      </button>
      <button aria-label="Slide sau" onClick={() => setI((i + 1) % slides.length)} className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/20 p-2 text-white backdrop-blur transition hover:bg-white/35 sm:block">
        <ChevronRight className="size-5" />
      </button>
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
        {slides.map((s, idx) => (
          <button key={s.title} aria-label={`Chuyển slide ${idx + 1}`} onClick={() => setI(idx)} className={`h-1.5 rounded-full bg-white transition-all ${idx === i ? "w-7" : "w-1.5 opacity-50"}`} />
        ))}
      </div>
    </section>
  );
}
