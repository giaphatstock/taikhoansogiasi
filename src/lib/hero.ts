export type HeroTheme = "indigo" | "rose" | "teal" | "amber";

export interface HeroSlotItem {
  slug: string;
  label: string;
  meta: string;
  fallbackHref: string;
  fallbackTag: string;
}

export interface HeroSlideItem {
  id: string;
  title: string;
  sub: string;
  href: string;
  cta: string;
  theme: HeroTheme;
  slots: HeroSlotItem[];
}

export const HERO_THEME_META: Record<
  HeroTheme,
  { label: string; glow: string; markCls: string; swatch: string }
> = {
  indigo: {
    label: "Xanh Indigo (AI)",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.14 272 / 0.35), transparent 70%)",
    markCls: "bg-indigo-500/20 text-indigo-200 ring-indigo-400/30",
    swatch: "bg-indigo-500",
  },
  rose: {
    label: "Đỏ rượu (Giải trí)",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.15 24 / 0.32), transparent 70%)",
    markCls: "bg-rose-500/20 text-rose-200 ring-rose-400/30",
    swatch: "bg-rose-500",
  },
  teal: {
    label: "Xanh ngọc (Thiết kế)",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.42 0.12 195 / 0.32), transparent 70%)",
    markCls: "bg-teal-500/20 text-teal-200 ring-teal-400/30",
    swatch: "bg-teal-500",
  },
  amber: {
    label: "Hổ phách (Khuyến mãi)",
    glow: "radial-gradient(60% 80% at 85% 20%, oklch(0.45 0.13 70 / 0.32), transparent 70%)",
    markCls: "bg-amber-500/20 text-amber-200 ring-amber-400/30",
    swatch: "bg-amber-500",
  },
};

export const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: "ai",
    title: "ChatGPT, Gemini, Claude\nchính hãng, kích hoạt nhanh",
    sub: "Tài khoản AI tốc độ cao, giá sỉ minh bạch. Giao nhanh 24 giờ, bảo hành trọn gói.",
    href: "/danh-muc/ai",
    cta: "Xem gói AI",
    theme: "indigo",
    slots: [
      {
        slug: "chatgpt-plus",
        label: "ChatGPT Plus",
        meta: "GPT-4o · Bảo hành 1 đổi 1",
        fallbackHref: "/danh-muc/ai",
        fallbackTag: "Bán chạy",
      },
      {
        slug: "gemini-pro",
        label: "Gemini Pro",
        meta: "Google AI · Dung lượng lớn",
        fallbackHref: "/danh-muc/ai",
        fallbackTag: "Phổ biến",
      },
      {
        slug: "claude-pro",
        label: "Claude Pro",
        meta: "Phân tích & viết chuyên sâu",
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
    theme: "rose",
    slots: [
      {
        slug: "netflix-premium",
        label: "Netflix Premium",
        meta: "4K UHD · Profile riêng",
        fallbackHref: "/danh-muc/giai-tri",
        fallbackTag: "4K UHD",
      },
      {
        slug: "youtube-premium",
        label: "YouTube Premium",
        meta: "Không quảng cáo + Music",
        fallbackHref: "/danh-muc/giai-tri",
        fallbackTag: "Chính chủ",
      },
      {
        slug: "spotify-premium",
        label: "Spotify Premium",
        meta: "Nhạc chất lượng cao, offline",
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
    theme: "teal",
    slots: [
      {
        slug: "canva-pro",
        label: "Canva Pro",
        meta: "Kho mẫu & Brand Kit đầy đủ",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Chính chủ",
      },
      {
        slug: "capcut-pro",
        label: "CapCut Pro",
        meta: "Xuất 4K, hiệu ứng không giới hạn",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Dựng video",
      },
      {
        slug: "adobe-creative-cloud",
        label: "Adobe Creative",
        meta: "Photoshop, Premiere, Illustrator",
        fallbackHref: "/danh-muc/thiet-ke",
        fallbackTag: "Bản quyền",
      },
    ],
  },
];

const VALID_THEMES = new Set<HeroTheme>(["indigo", "rose", "teal", "amber"]);

export function normalizeHeroSlides(raw: unknown): HeroSlideItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_HERO_SLIDES;
  const cleaned: HeroSlideItem[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<HeroSlideItem> | null | undefined;
    if (!item || typeof item !== "object") continue;
    const title = typeof item.title === "string" ? item.title.trim() : "";
    if (!title) continue;
    const theme: HeroTheme =
      typeof item.theme === "string" && VALID_THEMES.has(item.theme as HeroTheme)
        ? (item.theme as HeroTheme)
        : "indigo";
    const slots: HeroSlotItem[] = Array.isArray(item.slots)
      ? (item.slots as unknown[])
          .slice(0, 3)
          .filter((s): s is Partial<HeroSlotItem> => Boolean(s && typeof s === "object"))
          .map((s) => ({
            slug: typeof s.slug === "string" ? s.slug.trim() : "",
            label: typeof s.label === "string" ? s.label.trim() : "",
            meta: typeof s.meta === "string" ? s.meta.trim() : "",
            fallbackHref: typeof s.fallbackHref === "string" && s.fallbackHref.trim() ? s.fallbackHref.trim() : "/",
            fallbackTag: typeof s.fallbackTag === "string" && s.fallbackTag.trim() ? s.fallbackTag.trim() : "Xem thêm",
          }))
          .filter((s) => s.slug || s.label)
      : [];

    cleaned.push({
      id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : `slide-${i + 1}`,
      title,
      sub: typeof item.sub === "string" ? item.sub.trim() : "",
      href: typeof item.href === "string" && item.href.trim() ? item.href.trim() : "/",
      cta: typeof item.cta === "string" && item.cta.trim() ? item.cta.trim() : "Xem ngay",
      theme,
      slots,
    });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_HERO_SLIDES;
}
