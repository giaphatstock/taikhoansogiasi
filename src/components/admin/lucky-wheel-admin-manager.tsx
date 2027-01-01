"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Globe,
  History,
  Plus,
  RefreshCw,
  Save,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  LuckyWheelBlockedAttempt,
  LuckyWheelConfig,
  LuckyWheelPrize,
  LuckyWheelPrizeTier,
  LuckyWheelRewardType,
  LuckyWheelSpinRecord,
} from "@/lib/lucky-wheel";
import { formatDate } from "@/lib/format";

interface AvailableSite {
  slug: string;
  label: string;
  domainHint: string;
  is_active: boolean;
}

interface AdminStats {
  totalSpins: number;
  freeSpins: number;
  purchaseSpins: number;
  vouchersIssued: number;
  blockedCount: number;
}

const PRESET_COLORS = [
  "#334155",
  "#4338ca",
  "#0f766e",
  "#7c3aed",
  "#2563eb",
  "#d97706",
  "#059669",
  "#e11d48",
  "#db2777",
  "#0284c7",
];

const TIER_OPTIONS: { value: LuckyWheelPrizeTier; label: string }[] = [
  { value: "none", label: "Không trúng" },
  { value: "low", label: "Phổ thông" },
  { value: "medium", label: "Trung cấp" },
  { value: "high", label: "Giá trị cao" },
  { value: "jackpot", label: "Jackpot / Đặc biệt" },
];

const REWARD_TYPE_OPTIONS: { value: LuckyWheelRewardType; label: string }[] = [
  { value: "none", label: "Không có quà (May mắn lần sau)" },
  { value: "voucher_fixed", label: "Tự động tạo Voucher giảm tiền (VNĐ)" },
  { value: "voucher_percent", label: "Tự động tạo Voucher giảm (%)" },
  { value: "gift", label: "Quà tặng / Tài khoản (Trao qua Zalo)" },
];

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "2027-01-01T00:00";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LuckyWheelAdminManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<"config" | "history" | "fraud">("config");

  const [config, setConfig] = useState<LuckyWheelConfig | null>(null);
  const [availableSites, setAvailableSites] = useState<AvailableSite[]>([]);
  const [prizeClaimCounts, setPrizeClaimCounts] = useState<Record<string, number>>({});
  const [stats, setStats] = useState<AdminStats>({
    totalSpins: 0,
    freeSpins: 0,
    purchaseSpins: 0,
    vouchersIssued: 0,
    blockedCount: 0,
  });
  const [spins, setSpins] = useState<LuckyWheelSpinRecord[]>([]);
  const [blocked, setBlocked] = useState<LuckyWheelBlockedAttempt[]>([]);

  const applyLoadedPayload = useCallback((data: {
    config: LuckyWheelConfig;
    availableSites?: AvailableSite[];
    prizeClaimCounts?: Record<string, number>;
    stats: AdminStats;
    spins?: LuckyWheelSpinRecord[];
    blockedAttempts?: LuckyWheelBlockedAttempt[];
  }) => {
    setConfig(data.config);
    setAvailableSites(data.availableSites ?? []);
    setPrizeClaimCounts(data.prizeClaimCounts ?? {});
    setStats(data.stats);
    setSpins(data.spins ?? []);
    setBlocked(data.blockedAttempts ?? []);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/lucky-wheel", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tải cấu hình Vòng quay may mắn.");
        return;
      }
      applyLoadedPayload(data);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }, [applyLoadedPayload]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/lucky-wheel", { cache: "no-store" })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setError(data.error || "Không thể tải cấu hình Vòng quay may mắn.");
          return;
        }
        applyLoadedPayload(data);
      })
      .catch(() => {
        if (active) setError("Lỗi kết nối máy chủ.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyLoadedPayload]);

  const activePrizes = useMemo(() => (config?.prizes ?? []).filter((p) => p.is_active), [config]);

  const freeWeightTotal = useMemo(
    () =>
      Number(
        activePrizes.reduce((s, p) => s + (Number(p.free_weight_percent) || 0), 0).toFixed(2),
      ),
    [activePrizes],
  );

  const purchaseWeightTotal = useMemo(
    () =>
      Number(
        activePrizes.reduce((s, p) => s + (Number(p.purchase_weight_percent) || 0), 0).toFixed(2),
      ),
    [activePrizes],
  );

  function toggleSite(slug: string) {
    if (!config) return;
    const exists = config.enabled_sites.includes(slug);
    const nextSites = exists
      ? config.enabled_sites.filter((s) => s !== slug)
      : [...config.enabled_sites, slug];
    setConfig({ ...config, enabled_sites: nextSites });
  }

  function updatePrize(id: string, patch: Partial<LuckyWheelPrize>) {
    if (!config) return;
    setConfig({
      ...config,
      prizes: config.prizes.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }

  function addPrize() {
    if (!config) return;
    const idx = config.prizes.length;
    const newPrize: LuckyWheelPrize = {
      id: `prize-${Date.now()}`,
      name: `Giải thưởng mới #${idx + 1}`,
      short_label: `Quà #${idx + 1}`,
      description: "Mô tả phần thưởng và hướng dẫn sử dụng.",
      color: PRESET_COLORS[idx % PRESET_COLORS.length],
      tier: "low",
      reward_type: "voucher_fixed",
      reward_value: 10000,
      free_weight_percent: 0,
      purchase_weight_percent: 0,
      max_quantity: null,
      is_active: true,
    };
    setConfig({ ...config, prizes: [...config.prizes, newPrize] });
  }

  function removePrize(id: string) {
    if (!config) return;
    if (config.prizes.length <= 2) {
      setError("Vòng quay cần ít nhất 2 giải thưởng.");
      return;
    }
    setConfig({ ...config, prizes: config.prizes.filter((p) => p.id !== id) });
  }

  function normalizeWeights(field: "free_weight_percent" | "purchase_weight_percent") {
    if (!config) return;
    const active = config.prizes.filter((p) => p.is_active);
    const sum = active.reduce((s, p) => s + (Number(p[field]) || 0), 0);
    if (sum <= 0) return;

    let running = 0;
    const lastActiveId = active[active.length - 1]?.id;
    const nextPrizes = config.prizes.map((p) => {
      if (!p.is_active) return p;
      if (p.id === lastActiveId) {
        return { ...p, [field]: Math.max(0, Number((100 - running).toFixed(2))) };
      }
      const scaled = Number((((Number(p[field]) || 0) / sum) * 100).toFixed(2));
      running += scaled;
      return { ...p, [field]: scaled };
    });
    setConfig({ ...config, prizes: nextPrizes });
  }

  async function saveConfig() {
    if (!config) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch("/api/admin/lucky-wheel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lưu cấu hình thất bại.");
        return;
      }
      setConfig(data.config);
      setToast("Đã lưu cấu hình Vòng quay may mắn thành công!");
      window.setTimeout(() => setToast(null), 4000);
    } catch {
      setError("Lỗi mạng khi lưu cấu hình.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-24 rounded-3xl" />
        <div className="skeleton h-72 rounded-3xl" />
      </div>
    );
  }

  if (!config) {
    return (
      <div className="rounded-3xl border border-hot/30 bg-hot/5 p-6 text-sm text-hot">
        {error || "Không thể tải dữ liệu."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold text-muted-foreground">Tổng lượt quay</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{stats.totalSpins}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold text-muted-foreground">Lượt miễn phí</p>
          <p className="mt-1 text-2xl font-extrabold text-brand tabular-nums">{stats.freeSpins}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold text-muted-foreground">Lượt từ mua hàng</p>
          <p className="mt-1 text-2xl font-extrabold text-success tabular-nums">{stats.purchaseSpins}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold text-muted-foreground">Voucher đã cấp</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600 tabular-nums">{stats.vouchersIssued}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold text-muted-foreground">Chặn gian lận (IP/FP)</p>
          <p className="mt-1 text-2xl font-extrabold text-hot tabular-nums">{stats.blockedCount}</p>
        </div>
      </div>

      {/* Tabs + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border bg-card p-1 shadow-card">
          <button
            type="button"
            onClick={() => setTab("config")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === "config" ? "bg-brand text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="size-4" /> Cấu hình &amp; Tỉ lệ %
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === "history" ? "bg-brand text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="size-4" /> Lịch sử quay ({spins.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("fraud")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === "fraud" ? "bg-brand text-brand-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldAlert className="size-4" /> Chặn gian lận ({blocked.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3.5 py-2 text-sm font-semibold hover:bg-muted"
          >
            <RefreshCw className="size-4" /> Làm mới
          </button>
          {tab === "config" && (
            <button
              type="button"
              onClick={saveConfig}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-card transition hover:opacity-90 disabled:opacity-50"
            >
              <Save className="size-4" /> {saving ? "Đang lưu..." : "Lưu cấu hình"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-hot/30 bg-hot/10 px-4 py-3 text-sm font-medium text-hot">
          <AlertTriangle className="size-4 shrink-0" /> {error}
        </div>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-sm font-semibold text-success">
          <CheckCircle2 className="size-4 shrink-0" /> {toast}
        </div>
      )}

      {tab === "config" && (
        <div className="space-y-6">
          {/* 1. Website Targeting (Tick boxes) & General Toggles */}
          <section className="rounded-3xl border bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2">
              <Globe className="size-5 text-brand" />
              <h2 className="text-lg font-extrabold">Hiển thị &amp; Website áp dụng</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-muted/40 p-4">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                  className="mt-1 size-4 accent-brand"
                />
                <div>
                  <p className="text-sm font-bold">Bật Vòng quay may mắn toàn hệ thống</p>
                  <p className="text-xs text-muted-foreground">
                    Khi tắt, vòng quay sẽ ẩn trên tất cả các website.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-muted/40 p-4">
                <input
                  type="checkbox"
                  checked={config.auto_popup}
                  onChange={(e) => setConfig({ ...config, auto_popup: e.target.checked })}
                  className="mt-1 size-4 accent-brand"
                />
                <div>
                  <p className="text-sm font-bold">Tự động mở Popup khi khách vào web</p>
                  <p className="text-xs text-muted-foreground">
                    Mở mượt mà lần đầu ghé trang (cooldown 30 phút), luôn kèm nút nổi góc màn hình.
                  </p>
                </div>
              </label>
            </div>

            <div className="mt-5">
              <p className="mb-2.5 text-sm font-bold">Tick chọn các website được hiển thị vòng quay:</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {availableSites.map((site) => {
                  const checked = config.enabled_sites.includes(site.slug);
                  return (
                    <label
                      key={site.slug}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                        checked ? "border-brand bg-brand-soft/60" : "bg-background hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSite(site.slug)}
                          className="size-4 accent-brand"
                        />
                        <div>
                          <p className="text-sm font-bold">{site.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {site.domainHint} · slug: <code className="font-mono">{site.slug}</code>
                          </p>
                        </div>
                      </div>
                      {checked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-brand-foreground">
                          <Check className="size-3" /> Đang bật
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 2. Spin Quota & Purchase Spin Rule */}
          <section className="rounded-3xl border bg-card p-6 shadow-card">
            <h2 className="mb-4 text-lg font-extrabold">Quy định số lượt quay &amp; Tặng lượt khi mua hàng</h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">
                  Lượt miễn phí mặc định / tài khoản
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={config.default_free_spins_per_account}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      default_free_spins_per_account: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Mặc định 1 lượt (kể cả đăng ký mới), khóa chống trùng IP/thiết bị.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">
                  Số lượt tặng / đơn hàng thanh toán
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={config.spins_per_paid_order}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      spins_per_paid_order: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Tự động cộng khi đơn chuyển sang đã thanh toán / hoàn thành.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">
                  Áp dụng tặng lượt mua hàng từ ngày
                </label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocalValue(config.purchase_spin_start_date)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const iso = new Date(val).toISOString();
                    setConfig({ ...config, purchase_spin_start_date: iso });
                  }}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">Mặc định: 01/01/2027 00:00.</p>
              </div>

              <div className="flex items-center">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-muted/40 p-3.5">
                  <input
                    type="checkbox"
                    checked={config.purchase_spin_enabled}
                    onChange={(e) => setConfig({ ...config, purchase_spin_enabled: e.target.checked })}
                    className="mt-1 size-4 accent-brand"
                  />
                  <div>
                    <p className="text-sm font-bold">Bật tặng lượt mua hàng</p>
                    <p className="text-[11px] text-muted-foreground">
                      Dùng bảng tỉ lệ % ưu tiên riêng cho lượt mua hàng.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">Tiêu đề vòng quay</label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig({ ...config, title: e.target.value })}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">Mô tả ngắn</label>
                <input
                  type="text"
                  value={config.subtitle}
                  onChange={(e) => setConfig({ ...config, subtitle: e.target.value })}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </section>

          {/* 3. Prizes & Percentage Probabilities */}
          <section className="rounded-3xl border bg-card p-6 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">Danh sách giải thưởng &amp; Tỉ lệ trúng (%)</h2>
                <p className="text-xs text-muted-foreground">
                  Set tỉ lệ % riêng biệt: <strong>Lượt miễn phí (mở đầu)</strong> khó trúng quà giá trị cao hơn so với{" "}
                  <strong>Lượt từ mua hàng</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => normalizeWeights("free_weight_percent")}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                >
                  <Scale className="size-3.5" /> Chuẩn hóa % Miễn phí ({freeWeightTotal}%)
                </button>
                <button
                  type="button"
                  onClick={() => normalizeWeights("purchase_weight_percent")}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
                >
                  <Scale className="size-3.5" /> Chuẩn hóa % Mua hàng ({purchaseWeightTotal}%)
                </button>
                <button
                  type="button"
                  onClick={addPrize}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-brand-foreground hover:opacity-90"
                >
                  <Plus className="size-3.5" /> Thêm giải thưởng
                </button>
              </div>
            </div>

            <div className="mb-4 flex flex-wrap gap-3 text-xs">
              <span
                className={`rounded-full px-3 py-1 font-bold ${
                  Math.abs(freeWeightTotal - 100) < 0.01
                    ? "bg-success/15 text-success"
                    : "bg-amber-500/15 text-amber-700"
                }`}
              >
                Tổng % Lượt miễn phí: {freeWeightTotal}%
              </span>
              <span
                className={`rounded-full px-3 py-1 font-bold ${
                  Math.abs(purchaseWeightTotal - 100) < 0.01
                    ? "bg-success/15 text-success"
                    : "bg-amber-500/15 text-amber-700"
                }`}
              >
                Tổng % Lượt mua hàng: {purchaseWeightTotal}%
              </span>
              <span className="rounded-full bg-muted px-3 py-1 font-semibold text-muted-foreground">
                Đang bật: {activePrizes.length} / {config.prizes.length} ô
              </span>
            </div>

            <div className="space-y-3">
              {config.prizes.map((prize, idx) => {
                const claimed = prizeClaimCounts[prize.id] ?? 0;
                return (
                  <div
                    key={prize.id}
                    className={`rounded-2xl border p-4 transition ${
                      prize.is_active ? "bg-background" : "bg-muted/40 opacity-65"
                    }`}
                  >
                    <div className="grid gap-3 md:grid-cols-12">
                      <div className="flex items-center gap-2 md:col-span-3">
                        <input
                          type="color"
                          value={prize.color}
                          onChange={(e) => updatePrize(prize.id, { color: e.target.value })}
                          title="Màu ô trên vòng quay"
                          className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border p-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <label className="block text-[11px] font-bold text-muted-foreground">
                            Tên giải #{idx + 1}
                          </label>
                          <input
                            type="text"
                            value={prize.name}
                            onChange={(e) => updatePrize(prize.id, { name: e.target.value })}
                            className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm font-semibold"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-muted-foreground">Nhãn trên vòng</label>
                        <input
                          type="text"
                          value={prize.short_label}
                          onChange={(e) => updatePrize(prize.id, { short_label: e.target.value })}
                          maxLength={22}
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm font-semibold"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-muted-foreground">Loại phần thưởng</label>
                        <select
                          value={prize.reward_type}
                          onChange={(e) =>
                            updatePrize(prize.id, { reward_type: e.target.value as LuckyWheelRewardType })
                          }
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm"
                        >
                          {REWARD_TYPE_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-muted-foreground">
                          {prize.reward_type === "voucher_percent"
                            ? "Giảm (%)"
                            : prize.reward_type === "voucher_fixed"
                              ? "Giảm (VNĐ)"
                              : "Giá trị"}
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={prize.reward_type === "none" || prize.reward_type === "gift"}
                          value={prize.reward_value}
                          onChange={(e) =>
                            updatePrize(prize.id, { reward_value: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm font-semibold disabled:opacity-50"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-muted-foreground">Hạng giải</label>
                        <select
                          value={prize.tier}
                          onChange={(e) => updatePrize(prize.id, { tier: e.target.value as LuckyWheelPrizeTier })}
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm"
                        >
                          {TIER_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Row 2: Probabilities, stock, description, actions */}
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-brand">% Lượt miễn phí</label>
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          max={100}
                          value={prize.free_weight_percent}
                          onChange={(e) =>
                            updatePrize(prize.id, {
                              free_weight_percent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded-lg border border-brand/30 bg-brand-soft/40 px-2.5 py-1.5 text-sm font-bold text-brand"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-success">% Lượt mua hàng</label>
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          max={100}
                          value={prize.purchase_weight_percent}
                          onChange={(e) =>
                            updatePrize(prize.id, {
                              purchase_weight_percent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded-lg border border-success/30 bg-success/10 px-2.5 py-1.5 text-sm font-bold text-success"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-muted-foreground">
                          Giới hạn SL (đã trúng: {claimed})
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Không giới hạn"
                          value={prize.max_quantity ?? ""}
                          onChange={(e) =>
                            updatePrize(prize.id, {
                              max_quantity:
                                e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-bold text-muted-foreground">
                          Mô tả khi trúng thưởng
                        </label>
                        <input
                          type="text"
                          value={prize.description}
                          onChange={(e) => updatePrize(prize.id, { description: e.target.value })}
                          className="w-full rounded-lg border bg-card px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div className="flex items-end justify-end gap-2 md:col-span-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={prize.is_active}
                            onChange={(e) => updatePrize(prize.id, { is_active: e.target.checked })}
                            className="accent-brand"
                          />
                          Bật
                        </label>
                        <button
                          type="button"
                          onClick={() => removePrize(prize.id)}
                          aria-label="Xóa giải thưởng"
                          className="grid size-8 place-items-center rounded-lg border border-hot/25 text-hot hover:bg-hot/10"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Terms & Embedded Link */}
          <section className="rounded-3xl border bg-card p-6 shadow-card">
            <h2 className="mb-1 text-lg font-extrabold">Điều khoản &amp; Chữ embed link mở</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Chữ link sẽ được nhúng trực tiếp dưới nút Quay. Khi khách bấm vào sẽ mở hộp thoại hiển thị điều khoản minh bạch.
            </p>
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">
                  Chữ hiển thị link mở điều khoản
                </label>
                <input
                  type="text"
                  value={config.terms_link_text}
                  onChange={(e) => setConfig({ ...config, terms_link_text: e.target.value })}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-muted-foreground">
                  Nội dung điều khoản (khuyên ghi rõ lượt mở đầu khó trúng quà giá trị cao hơn lượt mua hàng)
                </label>
                <textarea
                  rows={10}
                  value={config.terms_content}
                  onChange={(e) => setConfig({ ...config, terms_content: e.target.value })}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === "history" && (
        <section className="overflow-hidden rounded-3xl border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Loại lượt</th>
                  <th className="px-4 py-3">Giải trúng</th>
                  <th className="px-4 py-3">Mã Voucher</th>
                  <th className="px-4 py-3">IP / Device</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {spins.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                      Chưa có lượt quay nào.
                    </td>
                  </tr>
                ) : (
                  spins.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/30">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {formatDate(s.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-semibold">
                          {s.site_slug}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{s.full_name}</p>
                        <p className="text-xs text-muted-foreground">{s.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        {s.spin_source === "purchase" ? (
                          <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-bold text-success">
                            Mua hàng
                          </span>
                        ) : (
                          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
                            Miễn phí
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">{s.prize_name}</td>
                      <td className="px-4 py-3">
                        {s.coupon_code ? (
                          <code className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-700">
                            {s.coupon_code}
                          </code>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                        <div>{s.ip || "—"}</div>
                        {s.fp_hash && <div className="opacity-70">fp:{s.fp_hash}</div>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "fraud" && (
        <section className="overflow-hidden rounded-3xl border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Website</th>
                  <th className="px-4 py-3">Email bị chặn</th>
                  <th className="px-4 py-3">Tín hiệu trùng / Cờ</th>
                  <th className="px-4 py-3">IP / Fingerprint</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {blocked.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      Chưa ghi nhận hành vi tạo nhiều tài khoản / gian lận nào.
                    </td>
                  </tr>
                ) : (
                  blocked.map((b) => (
                    <tr key={b.id} className="hover:bg-muted/30">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {formatDate(b.created_at)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{b.site_slug}</td>
                      <td className="px-4 py-3 font-semibold text-hot">{b.email}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-foreground">{b.matched_signal || "Fraud score cao"}</p>
                        <p className="text-muted-foreground">{b.reason}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                        <div>{b.ip || "—"}</div>
                        {b.fp_hash && <div>fp:{b.fp_hash}</div>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
