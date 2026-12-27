"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Gift,
  LayoutDashboard,
  Loader2,
  Package,
  Percent,
  Save,
  Shield,
  Store,
  TicketPercent,
  Wallet,
} from "lucide-react";
import { formatVND } from "@/lib/format";
import { ORDER_STATUS_META, type OrderStatus } from "@/types/order";
import { CouponManager } from "@/components/admin/coupon-manager";
import { QuotationManager } from "@/components/admin/quotation-manager";
import { AffiliateAdminManager } from "@/components/admin/affiliate-admin-manager";

type PartnerTab = "overview" | "pricing" | "coupons" | "affiliate" | "quotations" | "payouts";

interface PartnerData {
  partner: {
    id: string;
    slug: string;
    brand_name: string;
    zalo_phone: string | null;
    zalo_url: string | null;
    markup_percent: number;
    product_markups: Record<string, number>;
  };
  balance: {
    earned: number;
    pendingPayout: number;
    paidOut: number;
    available: number;
  };
  products: {
    id: string;
    name: string;
    slug: string;
    min_base_price: number;
  }[];
  orders: {
    id: string;
    ticket_code: string;
    customer_name: string;
    customer_email: string;
    base_amount: number;
    total_amount: number;
    commission_amount: number;
    status: OrderStatus;
    created_at: string;
  }[];
  payouts: {
    id: string;
    request_code: string;
    amount: number;
    bank_name: string;
    account_no: string;
    account_name: string;
    status: "pending" | "approved" | "rejected";
    admin_note: string | null;
    created_at: string;
  }[];
}

const payoutMeta = {
  pending: { label: "Chờ duyệt chuyển", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Đã chuyển tiền", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Từ chối (Đã hoàn)", cls: "bg-rose-100 text-rose-800" },
};

const navTabs: { id: PartnerTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Tổng quan & Đơn hàng", icon: LayoutDashboard },
  { id: "pricing", label: "Sản phẩm & Giá", icon: Package },
  { id: "coupons", label: "Mã giảm giá", icon: TicketPercent },
  { id: "affiliate", label: "Affiliate khách hàng", icon: Gift },
  { id: "quotations", label: "Báo giá & Hóa đơn", icon: FileText },
  { id: "payouts", label: "Rút hoa hồng", icon: Wallet },
];

function previewPrice(base: number, pct: number): number {
  if (pct <= 0) return base;
  return Math.round((base * (1 + pct / 100)) / 1000) * 1000;
}

export default function PartnerPortalPage() {
  const [activeTab, setActiveTab] = useState<PartnerTab>("overview");
  const [data, setData] = useState<PartnerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [markup, setMarkup] = useState(0);
  const [productMarkups, setProductMarkups] = useState<Record<string, string>>({});
  const [brandName, setBrandName] = useState("");
  const [zaloPhone, setZaloPhone] = useState("");
  const [savingMarkup, setSavingMarkup] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Withdrawal form
  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [accountName, setAccountName] = useState("");
  const [note, setNote] = useState("");
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/partner/me");
    const json = (await res.json()) as PartnerData & { error?: string };
    if (!res.ok) {
      setError(json.error ?? "Không thể tải dữ liệu đối tác.");
      return;
    }
    setData(json);
    setMarkup(json.partner.markup_percent);
    setProductMarkups(
      Object.fromEntries(Object.entries(json.partner.product_markups ?? {}).map(([k, v]) => [k, String(v)])),
    );
    setBrandName(json.partner.brand_name);
    setZaloPhone(json.partner.zalo_phone ?? "");
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function saveMarkup(e: React.FormEvent) {
    e.preventDefault();
    setSavingMarkup(true);
    setMsg(null);
    const parsedOverrides: Record<string, number> = {};
    for (const [pid, raw] of Object.entries(productMarkups)) {
      if (raw.trim() !== "" && !Number.isNaN(Number(raw))) {
        parsedOverrides[pid] = Math.max(0, Math.min(100, Number(raw)));
      }
    }
    const res = await fetch("/api/partner/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        markup_percent: markup,
        product_markups: parsedOverrides,
        brand_name: brandName,
        zalo_phone: zaloPhone,
        zalo_url: zaloPhone ? `https://zalo.me/${zaloPhone.replace(/\s+/g, "")}` : "",
      }),
    });
    const d = (await res.json()) as { ok?: boolean; error?: string };
    setSavingMarkup(false);
    if (res.ok) {
      setMsg(`Đã cập nhật mức lợi nhuận +${markup}%! Giá toàn bộ sản phẩm trên cửa hàng đã tự động cập nhật.`);
      await load();
    } else {
      setMsg(d.error ?? "Lỗi lưu cấu hình.");
    }
  }

  async function requestPayout(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingPayout(true);
    setPayoutMsg(null);
    const res = await fetch("/api/partner/payouts", {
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
    const d = (await res.json()) as { payout?: { request_code: string }; error?: string };
    setSubmittingPayout(false);
    if (res.ok && d.payout) {
      setPayoutMsg(`Đã gửi yêu cầu rút tiền ${d.payout.request_code}! Admin đã nhận thông báo trên Telegram và sẽ chuyển khoản sớm.`);
      setAmount("");
      setNote("");
      await load();
    } else {
      setPayoutMsg(d.error ?? "Không thể gửi yêu cầu rút tiền.");
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border bg-card p-8 shadow-card">
          <h1 className="text-xl font-extrabold">Kênh Đối tác</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/dang-nhap?next=/doi-tac" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground">
              Đăng nhập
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
      <div className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <div className="skeleton h-80 rounded-3xl" />
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-28 rounded-2xl" />
              ))}
            </div>
            <div className="skeleton h-64 rounded-3xl" />
          </div>
        </div>
      </div>
    );
  }

  const sampleBase = 200000;
  const sampleSell = previewPrice(sampleBase, markup);
  const sampleProfit = sampleSell - sampleBase;

  const requestedAmount = Number(amount) || 0;
  const isOverBalance = requestedAmount > data.balance.available;
  const isBelowMin = amount.trim() !== "" && requestedAmount < 10000;
  const canSubmitPayout =
    !submittingPayout && requestedAmount >= 10000 && requestedAmount <= data.balance.available && data.balance.available >= 10000;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Left Sidebar Panel — identical structure to AdminShell */}
        <aside className="h-fit rounded-3xl border bg-card p-4 shadow-card lg:sticky lg:top-28">
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground">
              <Shield className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{data.partner.brand_name}</p>
              <p className="text-xs font-semibold text-brand">Chủ shop đối tác</p>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Menu quản trị đối tác">
            {navTabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-opacity duration-150 ${
                    active
                      ? "bg-brand text-brand-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4 shrink-0" /> {label}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 border-t pt-3">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Store className="size-4" /> Về trang bán hàng
            </Link>
          </div>
        </aside>

        {/* Right Main Content Area */}
        <div className="min-w-0 space-y-6">
          {activeTab === "overview" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Tổng quan &amp; Đơn hàng</h1>
                <p className="text-sm text-muted-foreground">
                  Theo dõi doanh thu hoa hồng và toàn bộ đơn hàng phát sinh tại {data.partner.brand_name}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border-2 border-brand/30 bg-brand-soft/60 p-5 shadow-card">
                  <Wallet className="size-5 text-brand" />
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">Số dư tiếp thị khả dụng</p>
                  <p className="mt-1 text-2xl font-extrabold text-brand tabular-nums">{formatVND(data.balance.available)}</p>
                </div>
                <div className="rounded-2xl border bg-card p-5 shadow-card">
                  <Coins className="size-5 text-emerald-600" />
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">Tổng hoa hồng đã kiếm</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.earned)}</p>
                </div>
                <div className="rounded-2xl border bg-card p-5 shadow-card">
                  <Clock className="size-5 text-amber-600" />
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">Đang chờ duyệt rút</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.pendingPayout)}</p>
                </div>
                <div className="rounded-2xl border bg-card p-5 shadow-card">
                  <CheckCircle2 className="size-5 text-blue-600" />
                  <p className="mt-3 text-xs font-semibold text-muted-foreground">Tổng đã rút về ngân hàng</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatVND(data.balance.paidOut)}</p>
                </div>
              </div>

              <div className="rounded-3xl border bg-card p-6 shadow-card">
                <h2 className="mb-4 text-lg font-bold">Đơn hàng phát sinh từ cửa hàng ({data.orders.length})</h2>
                {data.orders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Chưa có đơn hàng nào.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-xs text-muted-foreground">
                          <th className="py-2 pr-3">Mã Ticket</th>
                          <th className="py-2 pr-3">Khách hàng</th>
                          <th className="py-2 pr-3 text-right">Giá gốc</th>
                          <th className="py-2 pr-3 text-right">Giá bán</th>
                          <th className="py-2 pr-3 text-right">Hoa hồng</th>
                          <th className="py-2 text-right">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {data.orders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-3 pr-3 font-mono text-xs font-bold text-brand">{o.ticket_code}</td>
                            <td className="py-3 pr-3">
                              <p className="font-medium">{o.customer_name}</p>
                              <p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString("vi-VN")}</p>
                            </td>
                            <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{formatVND(o.base_amount)}</td>
                            <td className="py-3 pr-3 text-right font-semibold tabular-nums">{formatVND(o.total_amount)}</td>
                            <td className="py-3 pr-3 text-right font-extrabold text-emerald-600 tabular-nums">+{formatVND(o.commission_amount)}</td>
                            <td className="py-3 text-right">
                              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${ORDER_STATUS_META[o.status].cls}`}>
                                {ORDER_STATUS_META[o.status].label}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "pricing" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Sản phẩm &amp; Giá bán</h1>
                <p className="text-sm text-muted-foreground">
                  Tự chỉnh % lợi nhuận chung, % lợi nhuận riêng từng sản phẩm và thông tin thương hiệu cửa hàng.
                </p>
              </div>

              <form onSubmit={saveMarkup} className="space-y-5 rounded-3xl border bg-card p-6 shadow-card">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-bold">
                      <Percent className="size-5 text-brand" /> Chỉnh % Lợi nhuận toàn bộ (0% – 100%)
                    </h2>
                    <span className="shrink-0 rounded-full bg-brand px-3.5 py-1 text-sm font-extrabold text-brand-foreground tabular-nums">
                      +{markup}%
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Áp dụng chung cho toàn bộ sản phẩm. <strong>Ghi chú:</strong> Nếu muốn chỉnh riêng cho từng sản phẩm cụ thể, vui lòng chỉnh ở bảng bên dưới.
                  </p>
                </div>

                <div className="space-y-3 rounded-2xl bg-muted/40 p-4">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={markup}
                    onChange={(e) => setMarkup(Number(e.target.value))}
                    className="h-2.5 w-full cursor-pointer accent-brand"
                  />
                  <div className="flex justify-between text-xs font-medium text-muted-foreground">
                    <span>0% (Bằng giá gốc)</span>
                    <span>25%</span>
                    <span>50%</span>
                    <span>75%</span>
                    <span>100% (x2 giá)</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border bg-card p-3 text-center text-xs">
                    <div>
                      <p className="text-muted-foreground">Ví dụ giá gốc</p>
                      <p className="mt-0.5 font-bold tabular-nums">{formatVND(sampleBase)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Giá khách mua</p>
                      <p className="mt-0.5 font-extrabold text-brand tabular-nums">{formatVND(sampleSell)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Hoa hồng bạn nhận</p>
                      <p className="mt-0.5 font-extrabold text-emerald-600 tabular-nums">+{formatVND(sampleProfit)}</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold">
                    Tên cửa hàng hiển thị (dùng cho Header &amp; Báo giá)
                    <input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
                  </label>
                  <label className="text-xs font-semibold">
                    Zalo hỗ trợ của bạn (dùng cho Footer &amp; Báo giá)
                    <input value={zaloPhone} onChange={(e) => setZaloPhone(e.target.value)} placeholder="09xxxxxxxx" className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
                  </label>
                </div>

                {msg && <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-brand">{msg}</p>}

                <button
                  type="submit"
                  disabled={savingMarkup}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-6 font-semibold text-brand-foreground shadow-card hover:opacity-90 disabled:opacity-60"
                >
                  {savingMarkup ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Lưu mức lợi nhuận &amp; thương hiệu
                </button>
              </form>

              <div className="rounded-3xl border bg-card p-6 shadow-card">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold">Chỉnh % lợi nhuận riêng từng sản phẩm (0% – 100%)</h2>
                    <p className="text-xs text-muted-foreground">
                      Tên &amp; kho sản phẩm tự động đồng bộ từ hệ thống tổng. Để trống ô % sẽ dùng mức mặc định (+{markup}%).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingMarkup}
                    onClick={(e) => void saveMarkup(e)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground shadow-card hover:opacity-90 disabled:opacity-60"
                  >
                    {savingMarkup ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Lưu bảng % sản phẩm
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="py-2 pr-3">Sản phẩm (Sync)</th>
                        <th className="py-2 pr-3 text-right">Giá gốc (từ)</th>
                        <th className="py-2 pr-3 text-center">% Lợi nhuận (0–100)</th>
                        <th className="py-2 pr-3 text-right">Giá bán trên shop</th>
                        <th className="py-2 text-right">Lãi/đơn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {(data.products ?? []).map((p) => {
                        const rawVal = productMarkups[p.id] ?? "";
                        const effPct = rawVal.trim() !== "" && !Number.isNaN(Number(rawVal)) ? Math.max(0, Math.min(100, Number(rawVal))) : markup;
                        const sell = previewPrice(p.min_base_price, effPct);
                        const profit = Math.max(0, sell - p.min_base_price);
                        return (
                          <tr key={p.id}>
                            <td className="py-2.5 pr-3 font-semibold">{p.name}</td>
                            <td className="py-2.5 pr-3 text-right tabular-nums text-muted-foreground">{formatVND(p.min_base_price)}</td>
                            <td className="py-2.5 pr-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  placeholder={`${markup}`}
                                  value={rawVal}
                                  onChange={(e) => setProductMarkups({ ...productMarkups, [p.id]: e.target.value })}
                                  className="h-8 w-20 rounded-lg border bg-background px-2 text-center text-xs font-bold text-brand outline-none focus:border-brand"
                                />
                                <span className="text-xs text-muted-foreground">%</span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-bold text-brand tabular-nums">{formatVND(sell)}</td>
                            <td className="py-2.5 text-right font-bold text-emerald-600 tabular-nums">+{formatVND(profit)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === "coupons" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Mã giảm giá</h1>
                <p className="text-sm text-muted-foreground">
                  Tạo mã khuyến mãi 5 ký tự áp dụng riêng cho {data.partner.brand_name}.
                </p>
              </div>
              <CouponManager endpoint="/api/partner/coupons" mode="partner" />
            </>
          )}

          {activeTab === "affiliate" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Affiliate khách hàng ({data.partner.brand_name})</h1>
                <p className="text-sm text-muted-foreground">
                  Tự chỉnh thưởng đơn đầu tiên, % từ đơn thứ 2 trở đi và duyệt lệnh rút Affiliate riêng cho {data.partner.brand_name}.
                </p>
              </div>
              <AffiliateAdminManager endpoint="/api/partner/affiliate" storeLabel={data.partner.brand_name} />
            </>
          )}

          {activeTab === "quotations" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Báo giá &amp; Bảng giá ({data.partner.brand_name})</h1>
                <p className="text-sm text-muted-foreground">
                  Tạo báo giá quảng cáo hoặc báo giá cho khách bằng thương hiệu, Zalo và giá bán của {data.partner.brand_name}.
                </p>
              </div>
              <QuotationManager
                mode="partner"
                quotationsEndpoint="/api/partner/quotations"
                canDelete
                partnerBranding={{
                  brandName: data.partner.brand_name,
                  zaloPhone: data.partner.zalo_phone ?? "",
                }}
              />
            </>
          )}

          {activeTab === "payouts" && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">Rút hoa hồng tiếp thị</h1>
                <p className="text-sm text-muted-foreground">
                  Gửi yêu cầu rút số dư hoa hồng khả dụng về tài khoản ngân hàng của bạn.
                </p>
              </div>

              <form onSubmit={requestPayout} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Tạo yêu cầu rút tiền</h2>
                  <button
                    type="button"
                    disabled={data.balance.available <= 0}
                    onClick={() => setAmount(String(data.balance.available))}
                    className="text-xs font-semibold text-brand hover:underline disabled:opacity-40"
                  >
                    Rút tất cả
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-brand/25 bg-brand-soft/60 px-4 py-3">
                  <span className="text-xs font-semibold text-muted-foreground">Số dư tiếp thị khả dụng</span>
                  <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(data.balance.available)}</span>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold">
                    Số tiền muốn rút (VND, tối thiểu 10.000đ) *
                    <input
                      type="number"
                      required
                      min={10000}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="VD: 100000"
                      className={`mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-bold outline-none ${
                        isOverBalance || isBelowMin ? "border-hot focus:border-hot" : "focus:border-brand"
                      }`}
                    />
                  </label>
                  {isOverBalance && (
                    <p className="text-xs font-semibold text-hot">
                      Số dư không đủ để rút (Khả dụng: {formatVND(data.balance.available)}, bạn nhập: {formatVND(requestedAmount)}).
                    </p>
                  )}
                  {!isOverBalance && isBelowMin && (
                    <p className="text-xs font-semibold text-hot">Số tiền rút tối thiểu là 10.000đ.</p>
                  )}
                  {!isOverBalance && !isBelowMin && requestedAmount >= 10000 && (
                    <p className="text-xs font-semibold text-emerald-600">
                      ✓ Đủ số dư để rút — Số dư còn lại sau rút: {formatVND(data.balance.available - requestedAmount)}
                    </p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold">
                    Ngân hàng nhận *
                    <input required value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Techcombank / MB / VCB..." className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
                  </label>
                  <label className="text-xs font-semibold">
                    Số tài khoản *
                    <input required value={accountNo} onChange={(e) => setAccountNo(e.target.value)} placeholder="1903..." className="mt-1 h-10 w-full rounded-xl border bg-background px-3 font-mono text-sm" />
                  </label>
                </div>

                <label className="block text-xs font-semibold">
                  Tên chủ tài khoản *
                  <input required value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="NGUYEN VAN A" className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm uppercase" />
                </label>

                <label className="block text-xs font-semibold">
                  Ghi chú (tùy chọn)
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Zalo liên hệ nếu cần..." className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" />
                </label>

                {payoutMsg && <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-brand">{payoutMsg}</p>}

                <button
                  type="submit"
                  disabled={!canSubmitPayout}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-white shadow-card hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submittingPayout && <Loader2 className="size-4 animate-spin" />}
                  {data.balance.available < 10000 ? "Chưa đủ số dư tối thiểu (10.000đ)" : isOverBalance ? "Số dư không đủ để rút" : "Gửi yêu cầu rút tiền"}
                </button>
              </form>

              <div className="rounded-3xl border bg-card p-6 shadow-card">
                <h2 className="mb-4 text-base font-bold">Lịch sử yêu cầu rút tiền ({data.payouts.length})</h2>
                {data.payouts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Chưa có yêu cầu rút tiền nào.</p>
                ) : (
                  <div className="space-y-3">
                    {data.payouts.map((p) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
                        <div>
                          <p className="font-mono text-xs font-bold text-brand">{p.request_code}</p>
                          <p className="text-sm font-semibold">
                            {p.bank_name} — <span className="font-mono">{p.account_no}</span> ({p.account_name})
                          </p>
                          <p className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString("vi-VN")}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-base font-extrabold tabular-nums">{formatVND(p.amount)}</span>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${payoutMeta[p.status].cls}`}>{payoutMeta[p.status].label}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
