"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Clock, Coins, Gift, Loader2, Megaphone, RotateCcw, Save, Users, X } from "lucide-react";
import { formatVND } from "@/lib/format";
import {
  DEFAULT_AFFILIATE_CONFIG,
  DEFAULT_NOTICE_BODY,
  DEFAULT_NOTICE_TITLE,
  renderAffiliateNotice,
  type AffiliateConfig,
  type AffiliateEarning,
  type AffiliatePayout,
} from "@/lib/affiliate";

interface AffiliateAdminData {
  site_slug: string;
  config: AffiliateConfig;
  stats: {
    totalAffiliates: number;
    totalRewards: number;
    pendingPayouts: number;
    paidOut: number;
  };
  earnings: AffiliateEarning[];
  payouts: AffiliatePayout[];
}

const payoutMeta = {
  pending: { label: "Chờ duyệt", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Đã chuyển", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Từ chối (Đã hoàn)", cls: "bg-rose-100 text-rose-800" },
};

export function AffiliateAdminManager({
  endpoint,
  storeLabel,
}: {
  endpoint: string;
  storeLabel: string;
}) {
  const [data, setData] = useState<AffiliateAdminData | null>(null);
  const [config, setConfig] = useState<AffiliateConfig>(DEFAULT_AFFILIATE_CONFIG);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(endpoint);
    if (!res.ok) return;
    const json = (await res.json()) as AffiliateAdminData;
    setData(json);
    setConfig(json.config);
  }, [endpoint]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config }),
    });
    setSaving(false);
    if (res.ok) {
      setMsg(`Đã lưu cấu hình Affiliate riêng cho ${storeLabel}.`);
      await load();
    } else {
      const d = (await res.json()) as { error?: string };
      setMsg(d.error ?? "Không thể lưu cấu hình.");
    }
  }

  async function handlePayout(payoutId: string, payoutStatus: "approved" | "rejected") {
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payoutId, payoutStatus }),
    });
    if (res.ok) {
      setMsg(payoutStatus === "approved" ? "Đã duyệt chuyển tiền Affiliate cho khách." : "Đã từ chối và hoàn số dư cho khách.");
      await load();
    }
  }

  if (!data) {
    return <div className="skeleton h-64 rounded-3xl" />;
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <Users className="size-4 text-brand" />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">Khách tham gia Affiliate</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{data.stats.totalAffiliates}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <Coins className="size-4 text-emerald-600" />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">Tổng hoa hồng đã thưởng</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.stats.totalRewards)}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <Clock className="size-4 text-amber-600" />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">Yêu cầu rút chờ duyệt</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">{formatVND(data.stats.pendingPayouts)}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <CheckCircle2 className="size-4 text-blue-600" />
          <p className="mt-2 text-xs font-semibold text-muted-foreground">Đã chi trả cho khách</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.stats.paidOut)}</p>
        </div>
      </div>

      {/* Program Config Form */}
      <form onSubmit={saveConfig} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
              <Gift className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">Cài đặt chương trình Affiliate ({storeLabel})</h2>
              <p className="text-xs text-muted-foreground">
                Chương trình hoàn toàn tách biệt với các cửa hàng khác. Hoa hồng chỉ cộng khi đơn được thanh toán hoàn tất.
              </p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border bg-background px-3.5 py-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="size-4 accent-brand"
            />
            {config.enabled ? "Đang bật" : "Đang tắt"}
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-semibold">
            Thưởng đơn hàng đầu tiên (VND)
            <input
              type="number"
              min={0}
              step={1000}
              value={config.first_order_bonus}
              onChange={(e) => setConfig({ ...config, first_order_bonus: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-bold tabular-nums outline-none focus:border-brand"
            />
          </label>
          <label className="text-xs font-semibold">
            Hoa hồng từ đơn thứ 2 trở đi (%)
            <input
              type="number"
              min={0}
              max={50}
              step={1}
              value={config.repeat_order_percent}
              onChange={(e) => setConfig({ ...config, repeat_order_percent: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-bold tabular-nums outline-none focus:border-brand"
            />
          </label>
          <label className="text-xs font-semibold">
            Số tiền rút tối thiểu (VND)
            <input
              type="number"
              min={10000}
              step={1000}
              value={config.min_payout}
              onChange={(e) => setConfig({ ...config, min_payout: Number(e.target.value) })}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-bold tabular-nums outline-none focus:border-brand"
            />
          </label>
        </div>

        {/* Welcome Popup Notice Editor (synced with bonus, percent & storeLabel) */}
        <div className="space-y-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="size-4 text-brand" />
              <h3 className="text-sm font-bold">Thông báo Popup khi khách truy cập web</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    notice_title: DEFAULT_NOTICE_TITLE,
                    notice_body: DEFAULT_NOTICE_BODY,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
              >
                <RotateCcw className="size-3" /> Mẫu mặc định
              </button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 py-1 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={config.notice_enabled}
                  onChange={(e) => setConfig({ ...config, notice_enabled: e.target.checked })}
                  className="size-3.5 accent-brand"
                />
                {config.notice_enabled ? "Hiện popup" : "Ẩn popup"}
              </label>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Dùng biến động <code className="rounded bg-muted px-1 font-mono">{"{{bonus}}"}</code> (tiền thưởng đơn đầu),{" "}
            <code className="rounded bg-muted px-1 font-mono">{"{{percent}}"}</code> (% từ đơn thứ 2) và{" "}
            <code className="rounded bg-muted px-1 font-mono">{"{{brand}}"}</code> (tên web) để nội dung luôn tự động đồng bộ khi bạn đổi mức thưởng.
          </p>

          <label className="block text-xs font-semibold">
            Tiêu đề thông báo
            <input
              value={config.notice_title}
              onChange={(e) => setConfig({ ...config, notice_title: e.target.value })}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand"
            />
          </label>

          <label className="block text-xs font-semibold">
            Nội dung thông báo
            <textarea
              rows={4}
              value={config.notice_body}
              onChange={(e) => setConfig({ ...config, notice_body: e.target.value })}
              className="mt-1 w-full rounded-xl border bg-background p-3 text-sm outline-none focus:border-brand"
            />
          </label>

          <div className="rounded-2xl border border-brand/20 bg-brand-soft/45 p-4 text-xs">
            <p className="font-bold text-brand">Xem trước nội dung khách sẽ thấy trên {storeLabel}:</p>
            <p className="mt-1.5 font-bold text-foreground">
              {renderAffiliateNotice(config.notice_title, {
                bonus: config.first_order_bonus,
                percent: config.repeat_order_percent,
                brand: storeLabel,
              })}
            </p>
            <p className="mt-1 whitespace-pre-line leading-relaxed text-muted-foreground">
              {renderAffiliateNotice(config.notice_body, {
                bonus: config.first_order_bonus,
                percent: config.repeat_order_percent,
                brand: storeLabel,
              })}
            </p>
          </div>
        </div>

        {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card hover:opacity-90 disabled:opacity-60"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Lưu cài đặt Affiliate
        </button>
      </form>

      {/* Payout Requests */}
      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Yêu cầu rút tiền Affiliate của khách ({data.payouts.length})</h2>
        {data.payouts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Chưa có yêu cầu rút tiền nào.</p>
        ) : (
          <div className="space-y-3">
            {data.payouts.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand">{p.request_code}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${payoutMeta[p.status].cls}`}>
                      {payoutMeta[p.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {p.full_name} ({p.email}) — {p.bank_name} <span className="font-mono">{p.account_no}</span> ({p.account_name})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(p.created_at).toLocaleString("vi-VN")} {p.note ? `• ${p.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(p.amount)}</span>
                  {p.status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handlePayout(p.id, "approved")}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="size-3.5" /> Duyệt
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePayout(p.id, "rejected")}
                        className="inline-flex items-center gap-1 rounded-xl border border-hot/40 px-3 py-2 text-xs font-semibold text-hot hover:bg-hot/10"
                      >
                        <X className="size-3.5" /> Từ chối
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Affiliate Earnings */}
      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Lịch sử thưởng Affiliate gần đây ({data.earnings.length})</h2>
        {data.earnings.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Chưa có giao dịch thưởng Affiliate nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Mã giới thiệu</th>
                  <th className="py-2 pr-3">Mã đơn</th>
                  <th className="py-2 pr-3">Người mua</th>
                  <th className="py-2 pr-3">Loại thưởng</th>
                  <th className="py-2 text-right">Số tiền thưởng</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.earnings.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs font-bold text-brand">{e.referrer_code}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{e.ticket_code}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{e.buyer_email}</td>
                    <td className="py-2.5 pr-3 text-xs">{e.reward_label}</td>
                    <td className="py-2.5 text-right font-bold text-success tabular-nums">+{formatVND(e.reward_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
