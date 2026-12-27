"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Info, Loader2, Plus, RefreshCw, TicketPercent, Trash2 } from "lucide-react";
import { formatVND } from "@/lib/format";
import { generateCouponCode, type CouponDiscountType, type CouponRecord } from "@/lib/coupons";

export function CouponManager({
  endpoint,
  mode,
}: {
  endpoint: string;
  mode: "main" | "partner";
}) {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState(() => generateCouponCode());
  const [discountType, setDiscountType] = useState<CouponDiscountType>("fixed");
  const [discountValue, setDiscountValue] = useState(20000);
  const [maxUses, setMaxUses] = useState(50);
  const [maxUsesPerUser, setMaxUsesPerUser] = useState(1);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = (await res.json()) as { coupons?: CouponRecord[] };
        setCoupons(data.coupons ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        discount_type: discountType,
        discount_value: discountValue,
        max_uses: maxUses,
        max_uses_per_user: maxUsesPerUser,
      }),
    });
    const data = (await res.json()) as { coupon?: CouponRecord; error?: string };
    setSaving(false);
    if (res.ok && data.coupon) {
      setMsg({ type: "ok", text: `Đã tạo mã giảm giá ${data.coupon.code}.` });
      setCode(generateCouponCode());
      await load();
    } else {
      setMsg({ type: "err", text: data.error ?? "Không thể tạo mã giảm giá." });
    }
  }

  async function toggleActive(c: CouponRecord) {
    await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, is_active: !c.is_active }),
    });
    await load();
  }

  async function handleDelete(c: CouponRecord) {
    if (!confirm(`Xóa mã giảm giá ${c.code}?`)) return;
    await fetch(`${endpoint}?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
            <TicketPercent className="size-5" />
          </span>
          <div>
            <h2 className="text-base font-bold">Tạo mã giảm giá (5 ký tự chữ &amp; số)</h2>
            <p className="text-xs text-muted-foreground">
              Khách nhập đúng 5 ký tự tại trang thanh toán sẽ tự động trừ tiền ngay. Lượt dùng chỉ bị trừ sau khi khách thanh toán xong đơn.
            </p>
          </div>
        </div>

        {mode === "partner" ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-600/30 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950">
            <Info className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">Lưu ý quan trọng về mức giảm tối đa cho cửa hàng Đối tác:</p>
              <p className="mt-1">
                Mã giảm giá chỉ áp dụng riêng tại cửa hàng của bạn và <strong>chỉ trừ trên phần hoa hồng (lợi nhuận)</strong> của shop,{" "}
                <strong>không bao giờ giảm thấp hơn giá gốc hệ thống</strong>.
              </p>
              <p className="mt-1">
                Ví dụ: sản phẩm A giá gốc <strong>50.000đ</strong>, shop cộng hoa hồng bán <strong>80.000đ</strong> (lời 30.000đ) → cho dù bạn tạo mã giảm{" "}
                <strong>100.000đ</strong> (hoặc 80%), hệ thống cũng chỉ trừ tối đa <strong>30.000đ</strong> để đưa sản phẩm về đúng giá gốc{" "}
                <strong>50.000đ</strong>.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-2xl border border-brand/20 bg-brand-soft/60 p-3.5 text-xs leading-relaxed text-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-brand" />
            <p>
              Mã tạo tại đây <strong>chỉ áp dụng riêng cho hệ thống chính (taikhoansogiasi)</strong>, không dùng được ở các trang đối tác. Bạn có thể chọn giảm theo số tiền tùy ý hoặc % trên giá trị đơn hàng.
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-semibold">
            Mã giảm giá (5 ký tự) *
            <div className="mt-1 flex gap-1.5">
              <input
                required
                maxLength={5}
                minLength={5}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="A7K9P"
                className="h-10 w-full rounded-xl border bg-background px-3 font-mono text-sm font-bold uppercase tracking-widest outline-none focus:border-brand"
              />
              <button
                type="button"
                title="Tạo mã 5 ký tự ngẫu nhiên"
                onClick={() => setCode(generateCouponCode())}
                className="grid size-10 shrink-0 place-items-center rounded-xl border bg-background hover:bg-muted"
              >
                <RefreshCw className="size-4" />
              </button>
            </div>
          </label>

          <label className="text-xs font-semibold">
            Kiểu giảm giá
            <select
              value={discountType}
              onChange={(e) => {
                const next = e.target.value as CouponDiscountType;
                setDiscountType(next);
                setDiscountValue(next === "percent" ? 10 : 20000);
              }}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-medium outline-none focus:border-brand"
            >
              <option value="fixed">Giảm số tiền (VND)</option>
              <option value="percent">Giảm theo % sản phẩm</option>
            </select>
          </label>

          <label className="text-xs font-semibold">
            {discountType === "percent" ? "Phần trăm giảm (1–100%)" : "Số tiền giảm (VND)"}
            <input
              type="number"
              required
              min={discountType === "percent" ? 1 : 1000}
              max={discountType === "percent" ? 100 : undefined}
              step={discountType === "percent" ? 1 : 1000}
              value={discountValue}
              onChange={(e) => setDiscountValue(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-bold tabular-nums outline-none focus:border-brand"
            />
          </label>

          <label className="text-xs font-semibold">
            Tổng lượt dùng tối đa
            <input
              type="number"
              required
              min={1}
              max={100000}
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-semibold tabular-nums outline-none focus:border-brand"
            />
          </label>

          <label className="text-xs font-semibold">
            Tối đa mỗi tài khoản
            <input
              type="number"
              required
              min={1}
              max={maxUses}
              value={maxUsesPerUser}
              onChange={(e) => setMaxUsesPerUser(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-right text-sm font-semibold tabular-nums outline-none focus:border-brand"
            />
          </label>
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

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Tạo mã giảm giá
        </button>
      </form>

      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h3 className="mb-4 text-base font-bold">Danh sách mã giảm giá ({coupons.length})</h3>
        {loading ? (
          <div className="skeleton h-28 rounded-2xl" />
        ) : coupons.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có mã giảm giá nào được tạo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-4">Mã</th>
                  <th className="py-2 pr-4">Mức giảm</th>
                  <th className="py-2 pr-4">Lượt đã dùng</th>
                  <th className="py-2 pr-4">Giới hạn / TK</th>
                  <th className="py-2 pr-4">Trạng thái</th>
                  <th className="py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {coupons.map((c) => {
                  const exhausted = c.used_count >= c.max_uses;
                  return (
                    <tr key={c.id}>
                      <td className="py-3 pr-4">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="rounded-lg bg-brand-soft px-2.5 py-1 font-mono text-sm font-extrabold tracking-widest text-brand">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            aria-label={`Sao chép mã ${c.code}`}
                            onClick={async () => {
                              await navigator.clipboard.writeText(c.code);
                              setCopiedId(c.id);
                              setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {copiedId === c.id ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-bold tabular-nums text-foreground">
                        {c.discount_type === "percent" ? `-${c.discount_value}%` : `-${formatVND(c.discount_value)}`}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        <span className={exhausted ? "font-bold text-hot" : "font-semibold"}>
                          {c.used_count} / {c.max_uses}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground tabular-nums">
                        {c.max_uses_per_user} lần / tài khoản
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            !c.is_active
                              ? "bg-muted text-muted-foreground"
                              : exhausted
                                ? "bg-hot/10 text-hot"
                                : "bg-success/10 text-success"
                          }`}
                        >
                          {!c.is_active ? "Đang tắt" : exhausted ? "Hết lượt" : "Đang hoạt động"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void toggleActive(c)}
                            className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                          >
                            {c.is_active ? "Tắt" : "Bật"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa mã ${c.code}`}
                            onClick={() => void handleDelete(c)}
                            className="rounded-lg p-1.5 text-hot hover:bg-hot/10"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
