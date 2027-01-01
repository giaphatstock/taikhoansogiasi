"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Crown,
  FileText,
  Gift,
  History,
  LogIn,
  MessageCircle,
  ShieldAlert,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { collectClientFingerprint } from "@/lib/client-fingerprint";
import type { LuckyWheelPublicPrize, LuckyWheelSpinSource } from "@/lib/lucky-wheel";
import { formatDate } from "@/lib/format";

interface SpinHistoryItem {
  id: string;
  spin_source: LuckyWheelSpinSource;
  prize_name: string;
  prize_short_label: string;
  prize_tier: LuckyWheelPublicPrize["tier"];
  reward_type: LuckyWheelPublicPrize["reward_type"];
  reward_value: number;
  coupon_code: string | null;
  created_at: string;
}

interface UserWheelPayload {
  free_spins_total: number;
  free_spins_used: number;
  free_spins_remaining: number;
  purchase_spins_total: number;
  purchase_spins_used: number;
  purchase_spins_remaining: number;
  total_spins_remaining: number;
  free_spin_blocked_reason: string | null;
  my_spins: SpinHistoryItem[];
}

interface WheelStatusResponse {
  show: boolean;
  site_slug?: string;
  brand?: string;
  zalo_url?: string;
  auto_popup?: boolean;
  title?: string;
  subtitle?: string;
  default_free_spins_per_account?: number;
  purchase_spin_enabled?: boolean;
  purchase_spin_start_date?: string;
  spins_per_paid_order?: number;
  terms_link_text?: string;
  terms_content?: string;
  updated_at?: string;
  prizes?: LuckyWheelPublicPrize[];
  logged_in?: boolean;
  user_state?: UserWheelPayload | null;
}

const SKIP_PREFIXES = ["/admin", "/doi-tac", "/dang-nhap", "/dang-ky", "/bao-gia"];
const AUTO_POPUP_COOLDOWN_MS = 30 * 60 * 1000; // 30 phút
const SPIN_DURATION_MS = 5200;

const CONFETTI_PIECES = [
  { left: "8%", color: "#6366f1", delay: "0s" },
  { left: "16%", color: "#ec4899", delay: "0.12s" },
  { left: "24%", color: "#0ea5e9", delay: "0.05s" },
  { left: "34%", color: "#10b981", delay: "0.18s" },
  { left: "44%", color: "#f59e0b", delay: "0.08s" },
  { left: "54%", color: "#8b5cf6", delay: "0.22s" },
  { left: "64%", color: "#f43f5e", delay: "0.04s" },
  { left: "74%", color: "#14b8a6", delay: "0.15s" },
  { left: "84%", color: "#fbbf24", delay: "0.1s" },
  { left: "92%", color: "#3b82f6", delay: "0.2s" },
];

function popupCooldownKey(siteSlug: string, updatedAt: string): string {
  return `tksgs.luckywheel.ts.${siteSlug}.${updatedAt}`;
}

function isWithinPopupCooldown(siteSlug: string, updatedAt: string): boolean {
  try {
    const raw = window.localStorage.getItem(popupCooldownKey(siteSlug, updatedAt));
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < AUTO_POPUP_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function markPopupSeen(siteSlug: string, updatedAt: string): void {
  try {
    window.localStorage.setItem(popupCooldownKey(siteSlug, updatedAt), String(Date.now()));
  } catch {
    /* ignore */
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function LuckyWheelWidget() {
  const pathname = usePathname();
  const { user } = useAuth();
  const shouldSkip = SKIP_PREFIXES.some((p) => pathname.startsWith(p));

  const [data, setData] = useState<WheelStatusResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedSource, setSelectedSource] = useState<LuckyWheelSpinSource>("purchase");

  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [resultSpin, setResultSpin] = useState<SpinHistoryItem | null>(null);
  const [resultDescription, setResultDescription] = useState<string>("");
  const [spinError, setSpinError] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const autoOpenedRef = useRef(false);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (shouldSkip) return;
    let active = true;
    let popupTimer: number | null = null;

    collectClientFingerprint()
      .then((fp) =>
        fetch("/api/lucky-wheel/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ fp }),
        }),
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((json: WheelStatusResponse | null) => {
        if (!active || !json) return;
        if (!json.show) {
          setData(null);
          return;
        }
        setData(json);

        const st = json.user_state;
        if (st) {
          if (st.purchase_spins_remaining > 0) setSelectedSource("purchase");
          else if (st.free_spins_remaining > 0) setSelectedSource("free");
        }

        if (
          json.auto_popup &&
          !autoOpenedRef.current &&
          !isWithinPopupCooldown(json.site_slug ?? "main", json.updated_at ?? "v1")
        ) {
          autoOpenedRef.current = true;
          popupTimer = window.setTimeout(() => {
            setOpen(true);
            markPopupSeen(json.site_slug ?? "main", json.updated_at ?? "v1");
          }, 900);
        }
      })
      .catch(() => {
        /* ignore network errors */
      });

    return () => {
      active = false;
      if (popupTimer) window.clearTimeout(popupTimer);
    };
  }, [shouldSkip, user?.id]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (termsOpen) setTermsOpen(false);
        else if (!spinning) setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, termsOpen, spinning]);

  const prizes = useMemo(() => data?.prizes ?? [], [data?.prizes]);
  const userState = data?.user_state ?? null;
  const totalRemaining = userState?.total_spins_remaining ?? 0;

  const bulbs = useMemo(() => {
    return Array.from({ length: 24 }, (_, idx) => {
      const pos = polarToCartesian(200, 200, 189, idx * 15);
      return { idx, x: pos.x, y: pos.y };
    });
  }, []);

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function handleSpin() {
    if (spinning || !data?.logged_in || totalRemaining <= 0 || prizes.length < 2) return;
    setSpinError(null);
    setResultSpin(null);
    setShowConfetti(false);
    setSpinning(true);

    try {
      const fp = await collectClientFingerprint();
      const res = await fetch("/api/lucky-wheel/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fp, spin_source: selectedSource }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setSpinError(json.error || "Không thể quay lúc này. Vui lòng thử lại.");
        setSpinning(false);
        return;
      }

      const targetIndex = Number(json.prize_index) || 0;
      const sliceAngle = 360 / prizes.length;
      const sliceCenter = (targetIndex + 0.5) * sliceAngle;
      const jitter = (Math.random() - 0.5) * sliceAngle * 0.4;
      const desiredMod = (360 - sliceCenter + jitter + 360) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const extraSpins = 6 * 360;
      const nextRotation = rotation + extraSpins + delta;

      setRotation(nextRotation);

      spinTimerRef.current = window.setTimeout(() => {
        setSpinning(false);
        const winningSpin = json.spin as SpinHistoryItem;
        setResultSpin(winningSpin);
        setResultDescription(json.prize?.description ?? "");
        if (winningSpin.reward_type !== "none") {
          setShowConfetti(true);
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                user_state: json.user_state as UserWheelPayload,
              }
            : prev,
        );
        const nextSt = json.user_state as UserWheelPayload;
        if (nextSt.purchase_spins_remaining > 0) setSelectedSource("purchase");
        else if (nextSt.free_spins_remaining > 0) setSelectedSource("free");
      }, SPIN_DURATION_MS + 100);
    } catch {
      setSpinError("Mất kết nối mạng. Vui lòng thử lại.");
      setSpinning(false);
    }
  }

  if (shouldSkip || !data?.show || prizes.length < 2) return null;

  const sliceAngle = 360 / prizes.length;

  return (
    <>
      {/* Floating Light-White Launcher Button */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          markPopupSeen(data.site_slug ?? "main", data.updated_at ?? "v1");
        }}
        aria-label="Mở Vòng quay may mắn"
        className="lw-float group fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 rounded-full border border-indigo-200/90 bg-white/95 py-2 pl-2 pr-4 text-slate-900 shadow-[0_12px_32px_rgba(79,70,229,0.20)] backdrop-blur-md transition hover:scale-[1.03] hover:border-indigo-300 hover:shadow-[0_16px_38px_rgba(79,70,229,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span className="relative grid size-10 place-items-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-sm">
          <Sparkles className="size-5 transition-transform duration-500 group-hover:rotate-45" />
          {data.logged_in && totalRemaining > 0 && (
            <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold leading-5 text-white ring-2 ring-white">
              {totalRemaining}
            </span>
          )}
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
            Vòng quay
          </span>
          <span className="block text-xs font-semibold text-slate-700">
            {data.logged_in
              ? totalRemaining > 0
                ? `Còn ${totalRemaining} lượt`
                : "Xem quà của bạn"
              : "Nhận 1 lượt FREE"}
          </span>
        </span>
      </button>

      {/* Main Light-White Harmonious Lucky Wheel Modal */}
      {open && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lucky-wheel-title"
        >
          {/* Soft Frosted Backdrop */}
          <div
            onClick={() => {
              if (!spinning) setOpen(false);
            }}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
          />

          {/* Outer Card: overflow-hidden clips decorative pastel glows so NO scrollbars ever appear */}
          <div className="relative z-10 w-full max-w-[860px] overflow-hidden rounded-[30px] border border-white/90 bg-gradient-to-br from-white via-[#fafbff] to-[#f4f6ff] text-slate-900 shadow-[0_28px_80px_rgba(30,41,82,0.22)]">
            {/* Soft Harmonious Pastel Mesh Accents (clipped cleanly) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-20 size-72 rounded-full bg-sky-200/50 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 right-0 size-80 rounded-full bg-violet-200/45 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-1/3 top-0 size-56 rounded-full bg-rose-100/55 blur-3xl"
            />

            {/* Confetti Celebration */}
            {showConfetti && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-30 h-80 overflow-hidden">
                {CONFETTI_PIECES.map((c, i) => (
                  <span
                    key={i}
                    className="lw-confetti absolute top-0 h-3 w-2 rounded-sm"
                    style={{ left: c.left, backgroundColor: c.color, animationDelay: c.delay }}
                  />
                ))}
              </div>
            )}

            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                if (!spinning) setOpen(false);
              }}
              disabled={spinning}
              aria-label="Đóng vòng quay"
              className="absolute right-4 top-4 z-20 grid size-9 place-items-center rounded-full border border-slate-200/80 bg-white/90 text-slate-500 shadow-sm transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
            >
              <X className="size-4" />
            </button>

            {/* Inner scroll wrapper ONLY for very short viewports, hidden scrollbar, zero horizontal overflow */}
            <div className="no-scrollbar relative z-10 max-h-[90vh] overflow-y-auto overflow-x-hidden">
              <div className="grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-[1.06fr_1fr]">
                {/* LEFT: Bright Pearlescent Precision Wheel */}
                <div className="flex flex-col items-center justify-center">
                  <div className="relative aspect-square w-full max-w-[330px] sm:max-w-[375px]">
                    {/* Top Glossy Coral-Indigo Pointer */}
                    <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1.5 drop-shadow-[0_6px_12px_rgba(79,70,229,0.3)]">
                      <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
                        <path
                          d="M18 42L4.5 14.5C3 11.2 5 4 18 4C31 4 33 11.2 31.5 14.5L18 42Z"
                          fill="url(#lw-pointer-light)"
                          stroke="#ffffff"
                          strokeWidth="2.5"
                        />
                        <circle cx="18" cy="14" r="4.5" fill="#ffffff" />
                        <defs>
                          <linearGradient id="lw-pointer-light" x1="18" y1="4" x2="18" y2="42" gradientUnits="userSpaceOnUse">
                            <stop stopColor="#f43f5e" />
                            <stop offset="1" stopColor="#e11d48" />
                          </linearGradient>
                        </defs>
                      </svg>
                    </div>

                    {/* Wheel SVG */}
                    <svg
                      viewBox="0 0 400 400"
                      className="h-full w-full drop-shadow-[0_18px_36px_rgba(79,70,229,0.18)]"
                    >
                      <defs>
                        <linearGradient id="lw-rim-pastel" x1="0" y1="0" x2="400" y2="400" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stopColor="#6366f1" />
                          <stop offset="35%" stopColor="#8b5cf6" />
                          <stop offset="70%" stopColor="#ec4899" />
                          <stop offset="100%" stopColor="#f59e0b" />
                        </linearGradient>
                        <radialGradient id="lw-sheen" cx="50%" cy="30%" r="70%">
                          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                          <stop offset="70%" stopColor="#ffffff" stopOpacity="0.03" />
                          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.12" />
                        </radialGradient>
                      </defs>

                      {/* Outer Harmonious Gradient Ring + Crisp White Inner Frame */}
                      <circle cx="200" cy="200" r="198" fill="url(#lw-rim-pastel)" />
                      <circle cx="200" cy="200" r="181" fill="#ffffff" />

                      {/* 24 Glowing White-Gold Dots on Rim */}
                      {bulbs.map((b) => (
                        <circle
                          key={b.idx}
                          cx={b.x}
                          cy={b.y}
                          r="4"
                          fill={b.idx % 2 === 0 ? "#ffffff" : "#fef08a"}
                          className={b.idx % 2 === 0 ? "lw-bulb-even" : "lw-bulb-odd"}
                          style={{ transformOrigin: `${b.x}px ${b.y}px` }}
                        />
                      ))}

                      {/* Rotating Slices */}
                      <g
                        style={{
                          transform: `rotate(${rotation}deg)`,
                          transformOrigin: "200px 200px",
                          transition: spinning
                            ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.85, 0.18, 1)`
                            : "none",
                        }}
                      >
                        {prizes.map((prize, idx) => {
                          const startA = idx * sliceAngle;
                          const endA = (idx + 1) * sliceAngle;
                          const midA = startA + sliceAngle / 2;
                          const path = buildSlicePath(200, 200, 176, startA, endA);
                          const labelPos = polarToCartesian(200, 200, 118, midA);
                          const isHigh = prize.tier === "high" || prize.tier === "jackpot";
                          // Keep text upright on both left & right halves of the wheel
                          const textAngle = midA > 180 ? midA + 90 : midA - 90;
                          return (
                            <g key={prize.id}>
                              <path
                                d={path}
                                fill={prize.color}
                                stroke="#ffffff"
                                strokeOpacity="0.92"
                                strokeWidth="2.2"
                              />
                              <g transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${textAngle})`}>
                                <text
                                  x="0"
                                  y="0"
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fill="#ffffff"
                                  fontSize={prizes.length >= 10 ? "10.5" : "12"}
                                  fontWeight="800"
                                  style={{ textShadow: "0 1px 2px rgba(15,23,42,0.45)" }}
                                >
                                  {isHigh ? `★ ${prize.short_label}` : prize.short_label}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                        <circle cx="200" cy="200" r="176" fill="url(#lw-sheen)" pointerEvents="none" />
                      </g>
                    </svg>

                    {/* Center Glossy White + Indigo Hub Button */}
                    <button
                      type="button"
                      onClick={handleSpin}
                      disabled={spinning || !data.logged_in || totalRemaining <= 0}
                      aria-label="Quay ngay"
                      className="absolute left-1/2 top-1/2 z-20 grid size-[74px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 text-white shadow-[0_8px_24px_rgba(99,102,241,0.45)] transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-75"
                    >
                      <span className="text-xs font-black uppercase tracking-wider">
                        {spinning ? "..." : "QUAY"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* RIGHT: Clean Light Controls, Spin Pools, Result & Embedded Terms */}
                <div className="space-y-4">
                  <div className="pr-8">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-indigo-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                      <Crown className="size-3.5 text-amber-500" /> {data.brand}
                    </span>
                    <h2
                      id="lucky-wheel-title"
                      className="mt-2.5 bg-gradient-to-r from-indigo-700 via-violet-600 to-fuchsia-600 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl"
                    >
                      {data.title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">{data.subtitle}</p>
                  </div>

                  {/* Guest vs Logged-in */}
                  {!data.logged_in ? (
                    <div className="rounded-2xl border border-indigo-100 bg-white/90 p-4 shadow-sm">
                      <p className="text-sm font-semibold text-slate-800">
                        Đăng nhập để nhận ngay{" "}
                        <span className="font-extrabold text-indigo-600">
                          {data.default_free_spins_per_account ?? 1} lượt quay miễn phí
                        </span>{" "}
                        (kể cả tài khoản mới)!
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Từ 01/01/2027, mỗi đơn hàng thanh toán thành công được cộng thêm +{data.spins_per_paid_order ?? 1}{" "}
                        lượt quay ưu tiên với tỉ lệ trúng quà giá trị cao hơn.
                      </p>
                      <Link
                        href={`/dang-nhap?next=${encodeURIComponent(pathname || "/")}`}
                        onClick={() => setOpen(false)}
                        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 px-4 py-3 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(99,102,241,0.3)] transition hover:brightness-105"
                      >
                        <LogIn className="size-4" /> Đăng nhập để quay ngay
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Spin Pool Cards */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSource("free")}
                          disabled={spinning || (userState?.free_spins_remaining ?? 0) <= 0}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            selectedSource === "free" && (userState?.free_spins_remaining ?? 0) > 0
                              ? "border-indigo-400 bg-indigo-50/75 shadow-sm ring-1 ring-indigo-300/60"
                              : "border-slate-200/80 bg-white/85 hover:border-indigo-200"
                          } disabled:opacity-55`}
                        >
                          <p className="text-[11px] font-bold text-indigo-600">Lượt miễn phí</p>
                          <p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">
                            {userState?.free_spins_remaining ?? 0}
                            <span className="ml-1 text-xs font-semibold text-slate-500">lượt</span>
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-500">Lượt mở đầu</p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedSource("purchase")}
                          disabled={spinning || (userState?.purchase_spins_remaining ?? 0) <= 0}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            selectedSource === "purchase" && (userState?.purchase_spins_remaining ?? 0) > 0
                              ? "border-emerald-400 bg-emerald-50/80 shadow-sm ring-1 ring-emerald-300/60"
                              : "border-slate-200/80 bg-white/85 hover:border-emerald-200"
                          } disabled:opacity-55`}
                        >
                          <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                            <Sparkles className="size-3" /> Lượt mua hàng
                          </p>
                          <p className="mt-0.5 text-xl font-black tabular-nums text-slate-900">
                            {userState?.purchase_spins_remaining ?? 0}
                            <span className="ml-1 text-xs font-semibold text-slate-500">lượt</span>
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-emerald-600">Tỉ lệ quà cao hơn</p>
                        </button>
                      </div>

                      {/* Anti-Fraud Notice */}
                      {userState?.free_spin_blocked_reason && (
                        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                          <div>
                            <p className="font-bold text-amber-800">Lượt miễn phí không khả dụng</p>
                            <p className="mt-0.5 leading-relaxed text-amber-800/90">
                              {userState.free_spin_blocked_reason} Bạn vẫn nhận được +1 lượt quay ưu tiên cho mỗi đơn hàng thanh toán thành công từ 01/01/2027.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Primary Spin CTA */}
                      <button
                        type="button"
                        onClick={handleSpin}
                        disabled={spinning || totalRemaining <= 0}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 px-5 py-3.5 text-base font-extrabold text-white shadow-[0_12px_28px_rgba(99,102,241,0.34)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Gift className="size-5" />
                        {spinning
                          ? "Đang quay may mắn..."
                          : totalRemaining > 0
                            ? selectedSource === "purchase" && (userState?.purchase_spins_remaining ?? 0) > 0
                              ? "QUAY NGAY (Lượt mua hàng ⭐)"
                              : "QUAY NGAY (Lượt miễn phí)"
                            : "Đã hết lượt — Mua hàng để nhận thêm"}
                      </button>
                    </div>
                  )}

                  {spinError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                      {spinError}
                    </div>
                  )}

                  {/* Prize Reveal Card */}
                  {resultSpin && (
                    <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 via-white to-fuchsia-50/80 p-4 shadow-sm">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                        {resultSpin.reward_type === "none" ? "Kết quả lượt quay" : "🎉 Chúc mừng bạn trúng thưởng!"}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-slate-900">{resultSpin.prize_name}</p>
                      {resultDescription && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{resultDescription}</p>
                      )}

                      {resultSpin.coupon_code && (
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 shadow-xs">
                          <div className="flex items-center gap-2">
                            <Ticket className="size-4 text-indigo-600" />
                            <span className="font-mono text-base font-black tracking-widest text-indigo-700">
                              {resultSpin.coupon_code}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(resultSpin.coupon_code!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-indigo-500"
                          >
                            {copiedCode === resultSpin.coupon_code ? (
                              <>
                                <Check className="size-3.5" /> Đã chép
                              </>
                            ) : (
                              <>
                                <Copy className="size-3.5" /> Chép mã
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {resultSpin.reward_type === "gift" && data.zalo_url && (
                        <a
                          href={data.zalo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <MessageCircle className="size-4" /> Nhắn Zalo CSKH nhận quà (Mã: {resultSpin.id.slice(0, 8)})
                        </a>
                      )}
                    </div>
                  )}

                  {/* Embedded Terms Link + My History */}
                  <div className="space-y-2 border-t border-slate-200/80 pt-3">
                    <p className="text-xs leading-relaxed text-slate-500">
                      Khi tham gia quay, bạn đồng ý với{" "}
                      <button
                        type="button"
                        onClick={() => setTermsOpen(true)}
                        className="inline font-bold text-indigo-600 underline decoration-indigo-400 underline-offset-2 transition hover:text-indigo-800"
                      >
                        {data.terms_link_text || "Điều khoản & Thể lệ Vòng quay may mắn"}
                      </button>{" "}
                      của hệ thống.
                    </p>

                    {data.logged_in && (userState?.my_spins?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setHistoryOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600"
                      >
                        <History className="size-3.5" />
                        {historyOpen ? "Ẩn quà đã trúng" : `Xem quà đã trúng (${userState?.my_spins.length})`}
                      </button>
                    )}

                    {historyOpen && userState && userState.my_spins.length > 0 && (
                      <div className="no-scrollbar max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200/80 bg-white/90 p-2.5 text-xs">
                        {userState.my_spins.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">{s.prize_name}</p>
                              <p className="text-[10px] text-slate-500">
                                {formatDate(s.created_at)} ·{" "}
                                {s.spin_source === "purchase" ? "Lượt mua hàng" : "Lượt miễn phí"}
                              </p>
                            </div>
                            {s.coupon_code && (
                              <button
                                type="button"
                                onClick={() => handleCopy(s.coupon_code!)}
                                className="shrink-0 rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700 hover:bg-indigo-200"
                              >
                                {copiedCode === s.coupon_code ? "Đã chép" : s.coupon_code}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Light-White Terms & Conditions Overlay */}
            {termsOpen && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-xs">
                <div className="flex max-h-[85%] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-indigo-600" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {data.terms_link_text || "Điều khoản & Thể lệ Vòng quay may mắn"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTermsOpen(false)}
                      aria-label="Đóng điều khoản"
                      className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="no-scrollbar overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                    {data.terms_content}
                  </div>
                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setTermsOpen(false)}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-500"
                    >
                      Đã hiểu &amp; Quay lại vòng quay
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
