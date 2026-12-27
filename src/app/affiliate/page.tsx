"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Clock, Coins, Copy, Gift, Link2, Loader2, Wallet } from "lucide-react";
import { formatVND } from "@/lib/format";
import type { AffiliateConfig, AffiliateEarning, AffiliatePayout, AffiliateProfile } from "@/lib/affiliate";
import { getOrCreateDeviceId } from "@/components/store/ref-capture";
import { collectClientFingerprint } from "@/lib/client-fingerprint";

interface AffiliateMeData {
  site_slug: string;
  config: AffiliateConfig;
  profile: AffiliateProfile;
  balance: {
    earned: number;
    pendingPayout: number;
    paidOut: number;
    available: number;
  };
  earnings: AffiliateEarning[];
  payouts: AffiliatePayout[];
}

const payoutMeta = {
  pending: { label: "Chờ duyệt chuyển", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Đã chuyển tiền", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Từ chối (Đã hoàn)", cls: "bg-rose-100 text-rose-800" },
};

export default function CustomerAffiliatePage() {
  const [data, setData] = useState<AffiliateMeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [accountName, setAccountName] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    const fp = await collectClientFingerprint();
    const res = await fetch("/api/affiliate/me", {
      headers: {
        "x-device-id": fp.device_id || getOrCreateDeviceId(),
        "x-fp-hash": fp.fp_hash,
      },
    });
    const json = (await res.json()) as AffiliateMeData & { error?: string };
    if (!res.ok) {
      setError(json.error ?? "Vui lòng đăng nhập để xem mục Affiliate.");
      return;
    }
    setData(json);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function submitPayout(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setPayoutMsg(null);
    const res = await fetch("/api/affiliate/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Number(amount),
        bank_name: bankName,
        account_no: accountNo,
        account_name: accountName,
        note,
      }),
    });
    const d = (await res.json()) as { payout?: AffiliatePayout; error?: string };
    setSubmitting(false);
    if (res.ok && d.payout) {
      setPayoutMsg({
        type: "ok",
        text: `Đã gửi yêu cầu rút ${formatVND(d.payout.amount)} (${d.payout.request_code}). Shop sẽ duyệt chuyển khoản sớm.`,
      });
      setAmount("");
      setNote("");
      await load();
    } else {
      setPayoutMsg({ type: "err", text: d.error ?? "Không thể gửi yêu cầu rút tiền." });
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border bg-card p-8 shadow-card">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
            <Gift className="size-7" />
          </span>
          <h1 className="mt-4 text-xl font-extrabold">Chương trình Affiliate — Giới thiệu nhận thưởng</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/dang-nhap?next=/affiliate"
              className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground"
            >
              Đăng nhập ngay
            </Link>
            <Link href="/" className="rounded-xl border px-5 py-2.5 text-sm font-semibold">
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 lg:px-6">
        <div className="skeleton h-40 rounded-3xl" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const referralLink = `${origin}/?ref=${data.profile.code}`;
  const minPayout = data.config.min_payout;
  const reqAmount = Number(amount) || 0;
  const isOver = reqAmount > data.balance.available;
  const isBelow = amount.trim() !== "" && reqAmount < minPayout;
  const canSubmit = !submitting && reqAmount >= minPayout && reqAmount <= data.balance.available && data.balance.available >= minPayout;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 lg:px-6">
      {/* Hero Banner with Referral Code & Policy */}
      <section className="relative overflow-hidden rounded-3xl bg-[oklch(0.19_0.028_268)] p-6 text-white shadow-card ring-1 ring-inset ring-white/10 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold">
              <Gift className="size-3.5" /> Chương trình Affiliate khách hàng
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Giới thiệu bạn bè — Nhận thưởng tiền mặt
            </h1>
            {data.config.enabled ? (
              <p className="text-sm leading-relaxed text-white/80">
                Chia sẻ mã giới thiệu của bạn: khi bạn bè mua <strong>đơn hàng đầu tiên</strong>, bạn nhận ngay{" "}
                <strong className="text-white">{formatVND(data.config.first_order_bonus)}</strong>. Từ{" "}
                <strong>đơn thứ 2 trở đi</strong>, bạn tiếp tục nhận{" "}
                <strong className="text-white">{data.config.repeat_order_percent}%</strong> trên giá trị mỗi đơn hàng!
              </p>
            ) : (
              <p className="text-sm text-amber-200">
                Chương trình Affiliate tại cửa hàng này hiện đang tạm dừng. Số dư hiện có của bạn vẫn có thể gửi yêu cầu rút bình thường.
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur-md">
            <p className="text-xs font-medium text-white/70">Mã giới thiệu riêng của bạn</p>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-4 py-3">
              <span className="font-mono text-2xl font-extrabold tracking-widest text-white">
                {data.profile.code}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(data.profile.code);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-foreground hover:opacity-90"
              >
                {copiedCode ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                {copiedCode ? "Đã copy" : "Copy mã"}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(referralLink);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 1500);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              {copiedLink ? <Check className="size-4 text-emerald-300" /> : <Link2 className="size-4" />}
              {copiedLink ? "Đã copy link giới thiệu!" : "Copy link giới thiệu (tự điền mã khi mua)"}
            </button>
          </div>
        </div>
      </section>

      {/* Anti-fraud & Program Rules Notice */}
      <section className="rounded-2xl border border-amber-600/30 bg-amber-50/85 p-5 text-sm text-amber-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
          <div className="space-y-2">
            <h2 className="font-bold">Lưu ý &amp; Các trường hợp không áp dụng hoa hồng</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed sm:text-[13px]">
              <li>
                <strong>Tự giới thiệu / Tự mua hàng (không phải người mua thật):</strong> Hệ thống AI quét và thuật toán đối soát đa tầng tự động phát hiện các dấu hiệu bất thường hoặc trùng lặp liên quan đến chủ mã (bao gồm cả dữ liệu liên kết và hành vi bất thường) →{" "}
                <strong>không áp dụng bất kỳ hoa hồng nào (0đ)</strong>.
              </li>
              <li>
                <strong>Người được giới thiệu tạo tài khoản phụ để nhập lại mã:</strong> Khi thuật toán cao cấp nhận diện hành vi tái sử dụng mã từ cùng nhóm người mua/tài khoản trước đó →{" "}
                <strong>chỉ tính thưởng {data.config.repeat_order_percent}% trên giá trị đơn hàng, không thưởng tiền mặt đơn đầu ({formatVND(data.config.first_order_bonus)})</strong>.
              </li>
              <li>
                <strong>Thời điểm ghi nhận:</strong> Hoa hồng chỉ được cộng vào số dư Affiliate sau khi đơn hàng được thanh toán hoàn tất và vượt qua bước kiểm duyệt tự động của hệ thống.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Balance KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-brand/30 bg-brand-soft/60 p-5 shadow-card">
          <Wallet className="size-5 text-brand" />
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Số dư khả dụng</p>
          <p className="mt-1 text-2xl font-extrabold text-brand tabular-nums">{formatVND(data.balance.available)}</p>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <Coins className="size-5 text-emerald-600" />
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Tổng thưởng đã nhận</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.earned)}</p>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <Clock className="size-5 text-amber-600" />
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Đang chờ duyệt rút</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.pendingPayout)}</p>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <CheckCircle2 className="size-5 text-blue-600" />
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Đã rút về ngân hàng</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.paidOut)}</p>
        </div>
      </div>

      {/* Withdrawal Form + Payout History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={submitPayout} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Yêu cầu rút tiền Affiliate</h2>
            <button
              type="button"
              disabled={data.balance.available <= 0}
              onClick={() => setAmount(String(data.balance.available))}
              className="text-xs font-semibold text-brand hover:underline disabled:opacity-40"
            >
              Rút tất cả
            </button>
          </div>

          <label className="block text-xs font-semibold">
            Số tiền muốn rút (tối thiểu {formatVND(minPayout)}) *
            <input
              type="number"
              required
              min={minPayout}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`VD: ${minPayout}`}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-bold tabular-nums outline-none focus:border-brand"
            />
          </label>
          {isOver && (
            <p className="text-xs font-semibold text-hot">
              Số dư khả dụng không đủ (hiện có {formatVND(data.balance.available)}).
            </p>
          )}
          {!isOver && isBelow && (
            <p className="text-xs font-semibold text-hot">Số tiền rút tối thiểu là {formatVND(minPayout)}.</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Ngân hàng nhận *
              <input required value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="MB / VCB / Techcombank..." className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
            </label>
            <label className="text-xs font-semibold">
              Số tài khoản *
              <input required value={accountNo} onChange={(e) => setAccountNo(e.target.value)} placeholder="09xxxxxxxx" className="mt-1 h-10 w-full rounded-xl border bg-background px-3 font-mono text-sm" />
            </label>
          </div>

          <label className="block text-xs font-semibold">
            Tên chủ tài khoản *
            <input required value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="NGUYEN VAN A" className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm uppercase" />
          </label>

          <label className="block text-xs font-semibold">
            Ghi chú (tùy chọn)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Zalo liên hệ..." className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
          </label>

          {payoutMsg && (
            <p
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                payoutMsg.type === "ok" ? "bg-success/10 text-success" : "bg-hot/10 text-hot"
              }`}
            >
              {payoutMsg.text}
            </p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {data.balance.available < minPayout
              ? `Chưa đủ tối thiểu (${formatVND(minPayout)})`
              : "Gửi yêu cầu rút tiền"}
          </button>
        </form>

        <div className="rounded-3xl border bg-card p-6 shadow-card">
          <h2 className="mb-4 text-base font-bold">Lịch sử rút tiền ({data.payouts.length})</h2>
          {data.payouts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Chưa có yêu cầu rút tiền nào.</p>
          ) : (
            <div className="space-y-3">
              {data.payouts.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5">
                  <div>
                    <p className="font-mono text-xs font-bold text-brand">{p.request_code}</p>
                    <p className="text-xs font-semibold">
                      {p.bank_name} — <span className="font-mono">{p.account_no}</span> ({p.account_name})
                    </p>
                    <p className="text-[11px] text-muted-foreground">{new Date(p.created_at).toLocaleString("vi-VN")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold tabular-nums">{formatVND(p.amount)}</p>
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${payoutMeta[p.status].cls}`}>
                      {payoutMeta[p.status].label}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Earnings History */}
      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Lịch sử hoa hồng giới thiệu ({data.earnings.length})</h2>
        {data.earnings.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Chưa có đơn hàng nào từ mã giới thiệu của bạn. Chia sẻ mã <strong>{data.profile.code}</strong> ngay để nhận thưởng!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Mã đơn</th>
                  <th className="py-2 pr-3">Khách mua</th>
                  <th className="py-2 pr-3">Mức thưởng</th>
                  <th className="py-2 pr-3 text-right">Giá trị đơn</th>
                  <th className="py-2 text-right">Hoa hồng nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.earnings.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 pr-3 font-mono text-xs font-bold text-brand">{e.ticket_code}</td>
                    <td className="py-3 pr-3 text-xs">
                      <p className="font-medium">{e.buyer_email}</p>
                      <p className="text-muted-foreground">{new Date(e.created_at).toLocaleString("vi-VN")}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">
                        {e.reward_label}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{formatVND(e.order_amount)}</td>
                    <td className="py-3 text-right font-extrabold text-success tabular-nums">+{formatVND(e.reward_amount)}</td>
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
