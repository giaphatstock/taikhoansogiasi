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
  { left: "8%", color: "#f59e0b", delay: "0s" },
  { left: "16%", color: "#ec4899", delay: "0.12s" },
  { left: "24%", color: "#38bdf8", delay: "0.05s" },
  { left: "34%", color: "#22c55e", delay: "0.18s" },
  { left: "44%", color: "#facc15", delay: "0.08s" },
  { left: "54%", color: "#a855f7", delay: "0.22s" },
  { left: "64%", color: "#fb7185", delay: "0.04s" },
  { left: "74%", color: "#34d399", delay: "0.15s" },
  { left: "84%", color: "#fbbf24", delay: "0.1s" },
  { left: "92%", color: "#60a5fa", delay: "0.2s" },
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
      // Subtle random jitter inside the winning slice (±20% of slice width)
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
      {/* Floating Launcher Button (always accessible smoothly) */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          markPopupSeen(data.site_slug ?? "main", data.updated_at ?? "v1");
        }}
        aria-label="Mở Vòng quay may mắn"
        className="lw-float group fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 rounded-full border border-amber-300/60 bg-gradient-to-r from-[#171b3f] via-[#252b63] to-[#171b3f] py-2 pl-2.5 pr-4 text-white shadow-[0_14px_36px_rgba(23,27,63,0.45)] transition hover:scale-[1.03] hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      >
        <span className="relative grid size-10 place-items-center rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-[#171b3f] shadow-inner">
          <Sparkles className="size-5 transition-transform duration-500 group-hover:rotate-45" />
          {data.logged_in && totalRemaining > 0 && (
            <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold leading-5 text-white ring-2 ring-[#171b3f]">
              {totalRemaining}
            </span>
          )}
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Vòng quay
          </span>
          <span className="block text-xs font-semibold text-white/95">
            {data.logged_in
              ? totalRemaining > 0
                ? `Còn ${totalRemaining} lượt`
                : "Xem quà của bạn"
              : "Nhận 1 lượt FREE"}
          </span>
        </span>
      </button>

      {/* Main Lucky Wheel Modal */}
      {open && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lucky-wheel-title"
        >
          {/* Backdrop */}
          <div
            onClick={() => {
              if (!spinning) setOpen(false);
            }}
            className="absolute inset-0 bg-[#070918]/75 backdrop-blur-sm transition-opacity"
          />

          {/* Modal Container */}
          <div className="relative z-10 max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-[28px] border border-amber-300/25 bg-[linear-gradient(145deg,#10142f_0%,#191f48_52%,#0d1026_100%)] text-white shadow-[0_32px_90px_rgba(0,0,0,0.6)]">
            {/* Ambient Gold Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-amber-400/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-24 size-72 rounded-full bg-indigo-400/20 blur-3xl"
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
              className="absolute right-4 top-4 z-20 grid size-9 place-items-center rounded-full bg-white/10 text-white/90 transition hover:bg-white/20 disabled:opacity-40"
            >
              <X className="size-4" />
            </button>

            <div className="relative z-10 grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-[1.08fr_1fr]">
              {/* LEFT: Precision Luxury Wheel */}
              <div className="flex flex-col items-center justify-center">
                <div className="relative aspect-square w-full max-w-[355px] sm:max-w-[390px]">
                  {/* Top Metallic Pointer */}
                  <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1.5 drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]">
                    <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
                      <path
                        d="M18 42L4 14C2.5 11 4.5 4 18 4C31.5 4 33.5 11 32 14L18 42Z"
                        fill="url(#lw-pointer-grad)"
                        stroke="#fef3c7"
                        strokeWidth="2.2"
                      />
                      <circle cx="18" cy="14" r="4.5" fill="#fef3c7" />
                      <defs>
                        <linearGradient id="lw-pointer-grad" x1="18" y1="4" x2="18" y2="42" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#f43f5e" />
                          <stop offset="1" stopColor="#b91c1c" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>

                  {/* Outer Gold Bezel + Animated LED Bulbs */}
                  <svg viewBox="0 0 400 400" className="h-full w-full drop-shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
                    <defs>
                      <linearGradient id="lw-gold-rim" x1="0" y1="0" x2="400" y2="400" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#fde68a" />
                        <stop offset="35%" stopColor="#f59e0b" />
                        <stop offset="70%" stopColor="#fef3c7" />
                        <stop offset="100%" stopColor="#b45309" />
                      </linearGradient>
                      <radialGradient id="lw-inner-gloss" cx="50%" cy="35%" r="65%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                        <stop offset="65%" stopColor="#ffffff" stopOpacity="0.02" />
                        <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
                      </radialGradient>
                    </defs>

                    {/* Outer Bezel */}
                    <circle cx="200" cy="200" r="198" fill="url(#lw-gold-rim)" />
                    <circle cx="200" cy="200" r="181" fill="#0f1229" />

                    {/* 24 Chasing LED Bulbs */}
                    {bulbs.map((b) => (
                      <circle
                        key={b.idx}
                        cx={b.x}
                        cy={b.y}
                        r="4.2"
                        fill={b.idx % 2 === 0 ? "#fef9c3" : "#fbbf24"}
                        className={b.idx % 2 === 0 ? "lw-bulb-even" : "lw-bulb-odd"}
                        style={{ transformOrigin: `${b.x}px ${b.y}px` }}
                      />
                    ))}

                    {/* Rotating Wheel Group */}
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
                        return (
                          <g key={prize.id}>
                            <path
                              d={path}
                              fill={prize.color}
                              stroke="#fef3c7"
                              strokeOpacity="0.45"
                              strokeWidth="1.5"
                            />
                            <g transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${midA - 90})`}>
                              <text
                                x="0"
                                y="0"
                                textAnchor="middle"
                                dominantBaseline="middle"
                                fill="#ffffff"
                                fontSize={prizes.length >= 10 ? "10.5" : "12"}
                                fontWeight="800"
                                style={{ textShadow: "0 1px 3px rgba(0,0,0,0.65)" }}
                              >
                                {isHigh ? `★ ${prize.short_label}` : prize.short_label}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                      <circle cx="200" cy="200" r="176" fill="url(#lw-inner-gloss)" pointerEvents="none" />
                    </g>
                  </svg>

                  {/* Center Embossed Hub Button */}
                  <button
                    type="button"
                    onClick={handleSpin}
                    disabled={spinning || !data.logged_in || totalRemaining <= 0}
                    aria-label="Quay ngay"
                    className="absolute left-1/2 top-1/2 z-20 grid size-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-amber-200 bg-gradient-to-b from-amber-300 via-amber-500 to-orange-600 text-[#141736] shadow-[0_0_28px_rgba(251,191,36,0.55)] transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-75"
                  >
                    <span className="text-xs font-black uppercase tracking-wider">
                      {spinning ? "..." : "QUAY"}
                    </span>
                  </button>
                </div>
              </div>

              {/* RIGHT: Info, Spin Pools, Result & Embedded Terms */}
              <div className="space-y-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                    <Crown className="size-3.5" /> {data.brand}
                  </span>
                  <h2 id="lucky-wheel-title" className="mt-2.5 text-2xl font-black tracking-tight text-white sm:text-3xl">
                    {data.title}
                  </h2>
                  <p className="mt-1 text-sm text-indigo-100/80">{data.subtitle}</p>
                </div>

                {/* Guest vs Logged-in Spin Balances */}
                {!data.logged_in ? (
                  <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
                    <p className="text-sm font-semibold text-white">
                      Đăng nhập để nhận ngay{" "}
                      <span className="text-amber-300">
                        {data.default_free_spins_per_account ?? 1} lượt quay miễn phí
                      </span>{" "}
                      (kể cả tài khoản mới)!
                    </p>
                    <p className="mt-1 text-xs text-indigo-200/75">
                      Từ 01/01/2027, mỗi đơn hàng thanh toán thành công được cộng thêm +{data.spins_per_paid_order ?? 1}{" "}
                      lượt quay ưu tiên với tỉ lệ trúng quà giá trị cao hơn.
                    </p>
                    <Link
                      href={`/dang-nhap?next=${encodeURIComponent(pathname || "/")}`}
                      onClick={() => setOpen(false)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-4 py-3 text-sm font-extrabold text-[#141736] shadow-lg transition hover:brightness-105"
                    >
                      <LogIn className="size-4" /> Đăng nhập để quay ngay
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Spin Pool Selector */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedSource("free")}
                        disabled={spinning || (userState?.free_spins_remaining ?? 0) <= 0}
                        className={`rounded-2xl border p-3 text-left transition ${
                          selectedSource === "free" && (userState?.free_spins_remaining ?? 0) > 0
                            ? "border-amber-300 bg-amber-400/15"
                            : "border-white/15 bg-white/5 hover:bg-white/10"
                        } disabled:opacity-55`}
                      >
                        <p className="text-[11px] font-semibold text-indigo-200/80">Lượt miễn phí</p>
                        <p className="mt-0.5 text-xl font-black tabular-nums text-white">
                          {userState?.free_spins_remaining ?? 0}
                          <span className="ml-1 text-xs font-medium text-indigo-200/70">lượt</span>
                        </p>
                        <p className="mt-0.5 text-[10px] text-indigo-200/65">Lượt mở đầu</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedSource("purchase")}
                        disabled={spinning || (userState?.purchase_spins_remaining ?? 0) <= 0}
                        className={`rounded-2xl border p-3 text-left transition ${
                          selectedSource === "purchase" && (userState?.purchase_spins_remaining ?? 0) > 0
                            ? "border-emerald-300 bg-emerald-400/15"
                            : "border-white/15 bg-white/5 hover:bg-white/10"
                        } disabled:opacity-55`}
                      >
                        <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                          <Sparkles className="size-3" /> Lượt mua hàng
                        </p>
                        <p className="mt-0.5 text-xl font-black tabular-nums text-white">
                          {userState?.purchase_spins_remaining ?? 0}
                          <span className="ml-1 text-xs font-medium text-emerald-200/80">lượt</span>
                        </p>
                        <p className="mt-0.5 text-[10px] text-emerald-200/80">Tỉ lệ quà cao hơn</p>
                      </button>
                    </div>

                    {/* Anti-Fraud Notice if Free Spin was blocked due to duplicate IP / device / FP */}
                    {userState?.free_spin_blocked_reason && (
                      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-300" />
                        <div>
                          <p className="font-bold text-amber-200">Lượt miễn phí không khả dụng</p>
                          <p className="mt-0.5 leading-relaxed text-amber-100/85">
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
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3.5 text-base font-black text-[#141736] shadow-[0_12px_30px_rgba(251,191,36,0.35)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Gift className="size-5" />
                      {spinning
                        ? "Đang quay may mắn..."
                        : totalRemaining > 0
                          ? selectedSource === "purchase" && (userState?.purchase_spins_remaining ?? 0) > 0
                            ? "QUAY NGAY (Lượt mua hàng ⭐)"
                            : "QUAY NGAY (Lượt miễn phí)"
                          : "Đã hết lượt quay — Mua hàng để nhận thêm"}
                    </button>
                  </div>
                )}

                {spinError && (
                  <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-100">
                    {spinError}
                  </div>
                )}

                {/* Prize Reveal Card */}
                {resultSpin && (
                  <div className="rounded-2xl border border-amber-300/45 bg-gradient-to-br from-amber-400/20 via-white/10 to-indigo-500/20 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      {resultSpin.reward_type === "none" ? "Kết quả lượt quay" : "🎉 Chúc mừng bạn trúng thưởng!"}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-white">{resultSpin.prize_name}</p>
                    {resultDescription && (
                      <p className="mt-1 text-xs leading-relaxed text-indigo-100/85">{resultDescription}</p>
                    )}

                    {resultSpin.coupon_code && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-[#0d1026]/80 px-3.5 py-2">
                        <div className="flex items-center gap-2">
                          <Ticket className="size-4 text-amber-300" />
                          <span className="font-mono text-base font-black tracking-widest text-amber-300">
                            {resultSpin.coupon_code}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(resultSpin.coupon_code!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-bold text-[#141736] hover:brightness-105"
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
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-400"
                      >
                        <MessageCircle className="size-4" /> Nhắn Zalo CSKH nhận quà (Mã: {resultSpin.id.slice(0, 8)})
                      </a>
                    )}
                  </div>
                )}

                {/* Embedded Terms Link + My History Toggle */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <p className="text-xs leading-relaxed text-indigo-200/80">
                    Khi tham gia quay, bạn đồng ý với{" "}
                    <button
                      type="button"
                      onClick={() => setTermsOpen(true)}
                      className="inline font-bold text-amber-300 underline decoration-amber-300/70 underline-offset-2 transition hover:text-amber-200"
                    >
                      {data.terms_link_text || "Điều khoản & Thể lệ Vòng quay may mắn"}
                    </button>{" "}
                    của hệ thống.
                  </p>

                  {data.logged_in && (userState?.my_spins?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setHistoryOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-200 hover:text-white"
                    >
                      <History className="size-3.5" />
                      {historyOpen ? "Ẩn quà đã trúng" : `Xem quà đã trúng (${userState?.my_spins.length})`}
                    </button>
                  )}

                  {historyOpen && userState && userState.my_spins.length > 0 && (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-2.5 text-xs">
                      {userState.my_spins.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{s.prize_name}</p>
                            <p className="text-[10px] text-indigo-200/65">
                              {formatDate(s.created_at)} · {s.spin_source === "purchase" ? "Lượt mua hàng" : "Lượt miễn phí"}
                            </p>
                          </div>
                          {s.coupon_code && (
                            <button
                              type="button"
                              onClick={() => handleCopy(s.coupon_code!)}
                              className="shrink-0 rounded-md bg-amber-400/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 hover:bg-amber-400/30"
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

            {/* Nested Terms & Conditions Overlay (opened via embedded link) */}
            {termsOpen && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070918]/85 p-4 backdrop-blur-sm">
                <div className="flex max-h-[85%] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-amber-300/30 bg-[#141838] text-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-amber-300" />
                      <h3 className="text-sm font-extrabold">
                        {data.terms_link_text || "Điều khoản & Thể lệ Vòng quay may mắn"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTermsOpen(false)}
                      aria-label="Đóng điều khoản"
                      className="grid size-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="overflow-y-auto px-5 py-4 text-xs leading-relaxed text-indigo-100/90 whitespace-pre-line">
                    {data.terms_content}
                  </div>
                  <div className="border-t border-white/10 px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setTermsOpen(false)}
                      className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-[#141736] hover:brightness-105"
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
