"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { formatVND } from "@/lib/format";

interface PartnerRow {
  id: string;
  slug: string;
  brand_name: string;
  owner_email: string;
  owners?: { id: string; email: string }[];
  markup_percent: number;
  is_active: boolean;
  stats: { earned: number; pending: number; approved: number; available: number; orderCount: number };
}

interface PayoutRow {
  id: string;
  request_code: string;
  partner_name: string;
  partner_slug: string;
  amount: number;
  bank_name: string;
  account_no: string;
  account_name: string;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

const payoutMeta = {
  pending: { label: "Chờ duyệt", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "Đã chuyển", cls: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Từ chối", cls: "bg-rose-100 text-rose-800" },
};

export default function AdminPartnersPage() {
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [slug, setSlug] = useState("");
  const [brandName, setBrandName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [markup, setMarkup] = useState(10);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/partners");
    const data = (await res.json()) as { partners?: PartnerRow[]; payouts?: PayoutRow[] };
    setPartners(data.partners ?? []);
    setPayouts(data.payouts ?? []);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setMsg(null);
    const res = await fetch("/api/admin/partners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, brand_name: brandName, owner_email: ownerEmail, markup_percent: markup }),
    });
    const d = (await res.json()) as { error?: string };
    setCreating(false);
    if (res.ok) {
      setMsg(`Đã tạo đối tác "${slug}". Đặt biến NEXT_PUBLIC_PARTNER_SLUG=${slug} trên project Vercel của đối tác.`);
      setSlug("");
      setBrandName("");
      setOwnerEmail("");
      await load();
    } else {
      setMsg(d.error ?? "Không thể tạo đối tác.");
    }
  }

  async function handlePayout(payoutId: string, payoutStatus: "approved" | "rejected") {
    const res = await fetch("/api/admin/partners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payoutId, payoutStatus }),
    });
    if (res.ok) {
      setMsg(payoutStatus === "approved" ? "Đã duyệt chuyển tiền cho đối tác." : "Đã từ chối và hoàn số dư cho đối tác.");
      await load();
    }
  }

  async function addOwnerEmail(partnerId: string) {
    const email = prompt("Nhập email tài khoản muốn thêm quyền quản lý cửa hàng đối tác này (không giới hạn số người):");
    if (!email || !email.trim()) return;
    const res = await fetch("/api/admin/partners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partnerId, owner_email: email.trim() }),
    });
    const d = (await res.json()) as { error?: string };
    setMsg(res.ok ? `Đã thêm tài khoản ${email.trim()} vào danh sách quản lý.` : d.error ?? "Lỗi cập nhật.");
    await load();
  }

  async function removeOwner(partnerId: string, userId: string, email: string) {
    if (!confirm(`Gỡ quyền quản lý của "${email}" khỏi đối tác này?`)) return;
    const res = await fetch("/api/admin/partners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partnerId, remove_owner_id: userId }),
    });
    const d = (await res.json()) as { error?: string };
    setMsg(res.ok ? `Đã gỡ quyền của ${email}.` : d.error ?? "Lỗi gỡ quyền.");
    await load();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Đối tác &amp; Duyệt Rút hoa hồng</h1>
        <p className="text-sm text-muted-foreground">
          Quản lý các trang Vercel đối tác dùng chung kho hàng &amp; duyệt lệnh rút tiền tiếp thị.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

      {/* Create Partner */}
      <form onSubmit={handleCreate} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="text-base font-bold">Thêm Đối tác mới</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold">
            Mã Slug (VD: doitac2) *
            <input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="doitac2" className="mt-1 h-10 w-full rounded-xl border px-3 font-mono text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Tên cửa hàng đối tác *
            <input required value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="SHOP AI ĐỐI TÁC" className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Email tài khoản đối tác (tùy chọn)
            <input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="doitac@gmail.com" className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            % Lợi nhuận ban đầu (0–100)
            <input type="number" min={0} max={100} value={markup} onChange={(e) => setMarkup(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card"
        >
          {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Tạo đối tác
        </button>
      </form>

      {/* Payout Requests */}
      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Yêu cầu rút tiền tiếp thị ({payouts.length})</h2>
        {payouts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Chưa có yêu cầu rút tiền nào.</p>
        ) : (
          <div className="space-y-3">
            {payouts.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand">{p.request_code}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${payoutMeta[p.status].cls}`}>
                      {payoutMeta[p.status].label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {p.partner_name} (<code className="text-xs">{p.partner_slug}</code>) — {p.bank_name}{" "}
                    <span className="font-mono">{p.account_no}</span> ({p.account_name})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(p.created_at).toLocaleString("vi-VN")} {p.note ? `• ${p.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg font-extrabold text-brand tabular-nums">{formatVND(p.amount)}</span>
                  {p.status === "pending" && (
                    <>
                      <button
                        onClick={() => void handlePayout(p.id, "approved")}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="size-3.5" /> Duyệt
                      </button>
                      <button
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

      {/* Partners list */}
      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Danh sách Đối tác ({partners.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 pr-3">Slug / Cửa hàng</th>
                <th className="py-2 pr-3">Email quản lý</th>
                <th className="py-2 pr-3 text-right">Lợi nhuận</th>
                <th className="py-2 pr-3 text-right">Đã kiếm</th>
                <th className="py-2 pr-3 text-right">Khả dụng</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {partners.map((pt) => (
                <tr key={pt.id}>
                  <td className="py-3 pr-3">
                    <p className="font-bold">{pt.brand_name}</p>
                    <p className="font-mono text-xs text-brand">{pt.slug}</p>
                  </td>
                  <td className="py-3 pr-3 text-xs text-muted-foreground">
                    {pt.owners && pt.owners.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {pt.owners.map((o) => (
                          <span
                            key={o.id}
                            className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                          >
                            {o.email}
                            <button
                              type="button"
                              aria-label={`Gỡ ${o.email}`}
                              onClick={() => void removeOwner(pt.id, o.id, o.email)}
                              className="rounded-full p-0.5 text-muted-foreground hover:bg-hot/10 hover:text-hot"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      "Chưa gán"
                    )}
                  </td>
                  <td className="py-3 pr-3 text-right font-bold text-brand">+{pt.markup_percent}%</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{formatVND(pt.stats.earned)}</td>
                  <td className="py-3 pr-3 text-right font-bold text-emerald-600 tabular-nums">{formatVND(pt.stats.available)}</td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void addOwnerEmail(pt.id)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                    >
                      <Plus className="size-3.5" /> Thêm email
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
