"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Product } from "@/types/catalog";
import { minVariant } from "@/lib/catalog";
import { formatVND } from "@/lib/format";
import {
  DEFAULT_HERO_SLIDES,
  HERO_THEME_META,
  type HeroSlideItem,
  type HeroSlotItem,
  type HeroTheme,
} from "@/lib/hero";
import { ProductThumb } from "@/components/store/product-thumb";

const THEMES: HeroTheme[] = ["indigo", "rose", "teal", "amber"];

function createEmptySlide(index: number): HeroSlideItem {
  return {
    id: `slide-${Date.now()}-${index}`,
    title: "Tiêu đề nổi bật\ndòng thứ hai ngắn gọn",
    sub: "Mô tả ngắn gọn 1–2 dòng về ưu đãi, bảo hành và tốc độ giao hàng.",
    href: "/danh-muc/ai",
    cta: "Xem ngay",
    theme: "indigo",
    slots: [],
  };
}

function createEmptySlot(): HeroSlotItem {
  return {
    slug: "",
    label: "Sản phẩm nổi bật",
    meta: "Mô tả ngắn 1 dòng",
    fallbackHref: "/",
    fallbackTag: "Nổi bật",
  };
}

export default function AdminBannerPage() {
  const [slides, setSlides] = useState<HeroSlideItem[]>(DEFAULT_HERO_SLIDES);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/admin/hero"), fetch("/api/admin/products")])
      .then(async ([hRes, pRes]) => {
        if (!active) return;
        if (hRes.ok) {
          const hData = (await hRes.json()) as { slides?: HeroSlideItem[] };
          if (active && hData.slides && hData.slides.length > 0) setSlides(hData.slides);
        }
        if (pRes.ok) {
          const pData = (await pRes.json()) as { products?: Product[] };
          if (active) setProducts(pData.products ?? []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const productBySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.slug, p);
    return map;
  }, [products]);

  const safeIdx = Math.min(activeIdx, Math.max(0, slides.length - 1));
  const current = slides[safeIdx] ?? DEFAULT_HERO_SLIDES[0];
  const themeMeta = HERO_THEME_META[current.theme] ?? HERO_THEME_META.indigo;

  function updateCurrent(patch: Partial<HeroSlideItem>) {
    setSlides((prev) => prev.map((s, idx) => (idx === safeIdx ? { ...s, ...patch } : s)));
  }

  function updateSlot(slotIdx: number, patch: Partial<HeroSlotItem>) {
    updateCurrent({
      slots: current.slots.map((slot, idx) => (idx === slotIdx ? { ...slot, ...patch } : slot)),
    });
  }

  function removeSlot(slotIdx: number) {
    updateCurrent({
      slots: current.slots.filter((_, idx) => idx !== slotIdx),
    });
  }

  function addSlot() {
    if (current.slots.length >= 3) return;
    updateCurrent({ slots: [...current.slots, createEmptySlot()] });
  }

  function addSlide() {
    const next = [...slides, createEmptySlide(slides.length + 1)];
    setSlides(next);
    setActiveIdx(next.length - 1);
  }

  function deleteSlide(idx: number) {
    if (slides.length <= 1) return;
    const next = slides.filter((_, i) => i !== idx);
    setSlides(next);
    setActiveIdx(Math.max(0, Math.min(idx, next.length - 1)));
  }

  function moveSlide(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSlides(next);
    setActiveIdx(target);
  }

  async function handleSave() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/hero", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slides }),
      });
      const data = (await res.json()) as { slides?: HeroSlideItem[]; error?: string };
      if (!res.ok) {
        setMsg({ type: "err", text: data.error ?? "Không thể lưu banner." });
      } else {
        if (data.slides) setSlides(data.slides);
        setMsg({ type: "ok", text: "Đã lưu và xuất bản Banner trang chủ!" });
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ." });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-10 w-64 rounded-xl" />
        <div className="skeleton h-64 rounded-3xl" />
        <div className="skeleton h-80 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Banner trang chủ</h1>
          <p className="text-sm text-muted-foreground">
            Chỉnh sửa tiêu đề, nút bấm, màu ánh sáng và 3 thẻ sản phẩm nổi bật bên phải Hero Banner.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSlides(DEFAULT_HERO_SLIDES);
              setActiveIdx(0);
              setMsg({ type: "ok", text: "Đã nạp lại mẫu mặc định (bấm Lưu để áp dụng)." });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3.5 py-2.5 text-xs font-semibold hover:bg-muted"
          >
            <RotateCcw className="size-3.5" /> Khôi phục mặc định
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Lưu &amp; Xuất bản
          </button>
        </div>
      </div>

      {msg && (
        <p
          role="status"
          className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
            msg.type === "ok" ? "bg-success/10 text-success" : "bg-hot/10 text-hot"
          }`}
        >
          {msg.text}
        </p>
      )}

      {/* Live Preview */}
      <div className="rounded-3xl border bg-card p-4 shadow-card sm:p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Xem trước trực tiếp — Slide {safeIdx + 1}/{slides.length}
        </p>
        <div className="relative overflow-hidden rounded-2xl bg-[oklch(0.19_0.028_268)] p-6 text-white ring-1 ring-inset ring-white/10 lg:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: themeMeta.glow }}
          />
          <div className="relative grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="space-y-3">
              <p className="whitespace-pre-line text-xl font-extrabold leading-tight sm:text-2xl">
                {current.title || "Chưa nhập tiêu đề"}
              </p>
              <p className="line-clamp-2 max-w-md text-xs leading-relaxed text-white/75 sm:text-sm">
                {current.sub || "Chưa nhập mô tả"}
              </p>
              <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-foreground">
                {current.cta || "Xem ngay"} <ArrowRight className="size-3.5" />
              </span>
            </div>

            <div className="space-y-2">
              {current.slots.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/20 p-4 text-center text-xs text-white/60">
                  Chưa có thẻ sản phẩm nào bên phải
                </p>
              ) : (
                current.slots.map((slot, sIdx) => {
                  const matched = slot.slug ? productBySlug.get(slot.slug) : undefined;
                  const lowest = matched && matched.variants.length > 0 ? minVariant(matched) : null;
                  return (
                    <div
                      key={`${slot.slug}-${sIdx}`}
                      className="flex items-center gap-3 rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5"
                    >
                      {matched?.thumbnail_url ? (
                        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
                          <ProductThumb
                            name={matched.name}
                            seed={matched.slug}
                            imageUrl={matched.thumbnail_url}
                            fit="contain"
                            sizes="36px"
                            className="size-full"
                          />
                        </span>
                      ) : (
                        <span
                          className={`grid size-9 shrink-0 place-items-center rounded-lg text-xs font-bold ring-1 ring-inset ${themeMeta.markCls}`}
                        >
                          {(matched?.name || slot.label || "?").charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {matched?.name || slot.label || "Sản phẩm"}
                        </p>
                        <p className="truncate text-[11px] text-white/65">{slot.meta || "—"}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        {lowest ? (
                          <>
                            <span className="block text-[10px] text-white/55">Chỉ từ</span>
                            <span className="block text-xs font-bold tabular-nums text-white">
                              {formatVND(lowest.sale_price)}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/90">
                            <Sparkles className="size-3" /> {slot.fallbackTag}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Slide Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-opacity duration-150 ${
              idx === safeIdx
                ? "bg-brand text-brand-foreground shadow-sm"
                : "border bg-card text-foreground hover:bg-muted"
            }`}
          >
            Slide {idx + 1}
          </button>
        ))}
        <button
          type="button"
          onClick={addSlide}
          className="inline-flex items-center gap-1 rounded-xl border border-dashed px-3.5 py-2 text-xs font-semibold text-brand hover:bg-brand-soft"
        >
          <Plus className="size-3.5" /> Thêm slide
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => moveSlide(safeIdx, -1)}
            aria-label="Đẩy slide lên trước"
            className="grid size-8 place-items-center rounded-lg border bg-card hover:bg-muted disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={safeIdx === slides.length - 1}
            onClick={() => moveSlide(safeIdx, 1)}
            aria-label="Đẩy slide xuống sau"
            className="grid size-8 place-items-center rounded-lg border bg-card hover:bg-muted disabled:opacity-40"
          >
            <ArrowDown className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={slides.length <= 1}
            onClick={() => deleteSlide(safeIdx)}
            aria-label="Xóa slide này"
            className="inline-flex h-8 items-center gap-1 rounded-lg border bg-card px-2.5 text-xs font-semibold text-hot hover:bg-hot/5 disabled:opacity-40"
          >
            <Trash2 className="size-3.5" /> Xóa slide
          </button>
        </div>
      </div>

      {/* Editor Form */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Column Editor */}
        <section className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
          <h2 className="text-base font-bold">Nội dung bên trái (Slide {safeIdx + 1})</h2>

          <label className="block text-xs font-semibold">
            Tiêu đề lớn (nhấn Enter để xuống dòng đẹp — nên giữ 2 dòng)
            <textarea
              rows={2}
              value={current.title}
              onChange={(e) => updateCurrent({ title: e.target.value })}
              className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>

          <label className="block text-xs font-semibold">
            Mô tả ngắn (1–2 dòng)
            <textarea
              rows={2}
              value={current.sub}
              onChange={(e) => updateCurrent({ sub: e.target.value })}
              className="mt-1.5 w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold">
              Chữ nút CTA
              <input
                value={current.cta}
                onChange={(e) => updateCurrent({ cta: e.target.value })}
                placeholder="VD: Khám phá giải trí"
                className="mt-1.5 h-10 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand"
              />
            </label>
            <label className="block text-xs font-semibold">
              Đường dẫn khi bấm nút
              <input
                value={current.href}
                onChange={(e) => updateCurrent({ href: e.target.value })}
                placeholder="/danh-muc/giai-tri"
                className="mt-1.5 h-10 w-full rounded-xl border bg-background px-3 font-mono text-sm outline-none focus:border-brand"
              />
            </label>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold">Tông ánh sáng nền</p>
            <div className="grid grid-cols-2 gap-2">
              {THEMES.map((t) => {
                const active = current.theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => updateCurrent({ theme: t })}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      active ? "border-brand bg-brand-soft text-brand" : "bg-background hover:bg-muted"
                    }`}
                  >
                    <span className={`size-3 rounded-full ${HERO_THEME_META[t].swatch}`} />
                    {HERO_THEME_META[t].label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Column Slots Editor */}
        <section className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Thẻ sản phẩm bên phải ({current.slots.length}/3)</h2>
              <p className="text-xs text-muted-foreground">
                Chọn sản phẩm có sẵn để tự lấy ảnh &amp; giá thật từ kho.
              </p>
            </div>
            {current.slots.length < 3 && (
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex items-center gap-1 rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand hover:opacity-85"
              >
                <Plus className="size-3.5" /> Thêm thẻ
              </button>
            )}
          </div>

          <div className="space-y-3">
            {current.slots.map((slot, sIdx) => (
              <div key={sIdx} className="space-y-2.5 rounded-2xl border bg-muted/30 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-muted-foreground">Thẻ #{sIdx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeSlot(sIdx)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-hot hover:underline"
                  >
                    <Trash2 className="size-3.5" /> Xóa
                  </button>
                </div>

                <label className="block text-xs font-semibold">
                  Chọn sản phẩm từ kho (tự động lấy ảnh &amp; giá)
                  <select
                    value={products.some((p) => p.slug === slot.slug) ? slot.slug : ""}
                    onChange={(e) => {
                      const slug = e.target.value;
                      const picked = products.find((p) => p.slug === slug);
                      updateSlot(sIdx, {
                        slug,
                        label: picked ? picked.name : slot.label,
                        meta: picked && !slot.meta ? picked.short_description : slot.meta,
                      });
                    }}
                    className="mt-1 h-9 w-full rounded-xl border bg-background px-2.5 text-xs font-medium outline-none focus:border-brand"
                  >
                    <option value="">— Tự nhập thủ công / Sắp mở bán —</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name} ({p.slug})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block text-xs font-semibold">
                    Tên hiển thị dự phòng
                    <input
                      value={slot.label}
                      onChange={(e) => updateSlot(sIdx, { label: e.target.value })}
                      className="mt-1 h-9 w-full rounded-xl border bg-background px-2.5 text-xs outline-none focus:border-brand"
                    />
                  </label>
                  <label className="block text-xs font-semibold">
                    Mô tả ngắn dòng 2
                    <input
                      value={slot.meta}
                      onChange={(e) => updateSlot(sIdx, { meta: e.target.value })}
                      placeholder="4K UHD · Profile riêng"
                      className="mt-1 h-9 w-full rounded-xl border bg-background px-2.5 text-xs outline-none focus:border-brand"
                    />
                  </label>
                </div>

                {!products.some((p) => p.slug === slot.slug) && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block text-xs font-semibold">
                      Nhãn góc phải (khi chưa có giá)
                      <input
                        value={slot.fallbackTag}
                        onChange={(e) => updateSlot(sIdx, { fallbackTag: e.target.value })}
                        placeholder="Theo yêu cầu"
                        className="mt-1 h-9 w-full rounded-xl border bg-background px-2.5 text-xs outline-none focus:border-brand"
                      />
                    </label>
                    <label className="block text-xs font-semibold">
                      Link khi bấm thẻ
                      <input
                        value={slot.fallbackHref}
                        onChange={(e) => updateSlot(sIdx, { fallbackHref: e.target.value })}
                        placeholder="/danh-muc/ai"
                        className="mt-1 h-9 w-full rounded-xl border bg-background px-2.5 font-mono text-xs outline-none focus:border-brand"
                      />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
