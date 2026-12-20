"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, Save } from "lucide-react";
import type { Role } from "@/components/auth/auth-provider";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

interface Pay2SState {
  mode: "webhook" | "gateway";
  webhook_token: string;
  partner_code: string;
  access_key: string;
  secret_key: string;
}

const DEFAULT_PAY2S_STATE: Pay2SState = {
  mode: "webhook",
  webhook_token: "",
  partner_code: "",
  access_key: "",
  secret_key: "",
};

interface UserRow {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  created_at: string;
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
      <div>
        <span className="font-semibold text-muted-foreground">{label}: </span>
        <code className="font-mono font-bold text-brand">{value}</code>
      </div>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        }}
        className="inline-flex items-center gap-1 rounded-lg border bg-card px-2 py-1 font-semibold hover:border-brand"
      >
        {ok ? <Check className="size-3 text-success" /> : <Copy className="size-3" />} {ok ? "Đã copy" : "Copy"}
      </button>
    </div>
  );
}

export default function AdminSettingsPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [vietqr, setVietqr] = useState<VietQRConfig>(DEFAULT_VIETQR);
  const [company, setCompany] = useState<CompanyConfig>(DEFAULT_COMPANY);
  const [pay2s, setPay2s] = useState<Pay2SState>(DEFAULT_PAY2S_STATE);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [uRes, sRes] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/settings")]);
    if (uRes.status === 403) {
      setError("Chỉ Super Admin mới có quyền truy cập trang này.");
      return;
    }
    const uData = (await uRes.json()) as { users?: UserRow[] };
    const sData = (await sRes.json()) as { vietqr?: VietQRConfig; company?: CompanyConfig; pay2s?: Pay2SState };
    setUsers(uData.users ?? []);
    if (sData.vietqr) setVietqr(sData.vietqr);
    if (sData.company) setCompany(sData.company);
    if (sData.pay2s) setPay2s(sData.pay2s);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function changeRole(id: string, role: Role) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    const d = (await res.json()) as { error?: string };
    if (res.ok) {
      setMsg("Đã cập nhật phân quyền.");
      await load();
    } else {
      setMsg(d.error ?? "Không thể cập nhật quyền.");
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vietqr, company, pay2s }),
    });
    setSaving(false);
    setMsg(res.ok ? "Đã lưu cấu hình hệ thống & Pay2S." : "Lỗi lưu cấu hình.");
  }

  if (error) return <div className="rounded-2xl border bg-card p-6 text-sm text-hot">{error}</div>;

  const origin = company.website?.replace(/\/$/, "") || "https://taikhoansogiasi.vercel.app";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Phân quyền &amp; Cài đặt hệ thống</h1>
        <p className="text-sm text-muted-foreground">Cấu hình ngân hàng VietQR, cổng thanh toán tự động Pay2S và phân quyền.</p>
      </div>

      {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

      <form onSubmit={saveSettings} className="space-y-6 rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="text-base font-bold">1. Cấu hình Ngân hàng VietQR</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-semibold">
            Mã ngân hàng (VD: MB, VCB, ACB, TCB)
            <input value={vietqr.bank_id} onChange={(e) => setVietqr({ ...vietqr, bank_id: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Số tài khoản
            <input value={vietqr.account_no} onChange={(e) => setVietqr({ ...vietqr, account_no: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 font-mono text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Tên chủ tài khoản (không dấu)
            <input value={vietqr.account_name} onChange={(e) => setVietqr({ ...vietqr, account_name: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
        </div>

        <div className="space-y-4 border-t pt-5">
          <div>
            <h2 className="text-base font-bold">2. Cổng thanh toán tự động Pay2S (Chống bấm láo 100%)</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Đơn hàng chỉ được duyệt khi Pay2S xác nhận tiền thực sự vào ngân hàng đúng số tiền và đúng mã Ticket.
            </p>
          </div>

          <div className="grid gap-2">
            <CopyLine label="Webhook URL (dán vào mục Webhook trên Pay2S)" value={`${origin}/api/payment/pay2s/webhook`} />
            <CopyLine label="IPN URL (dùng cho chế độ Gateway)" value={`${origin}/api/payment/pay2s/ipn`} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Chế độ hoạt động
              <select
                value={pay2s.mode}
                onChange={(e) => setPay2s({ ...pay2s, mode: e.target.value as "webhook" | "gateway" })}
                className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm font-medium"
              >
                <option value="webhook">VietQR trên Web + Pay2S Webhook tự duyệt (Khuyên dùng)</option>
                <option value="gateway">Chuyển hướng sang trang cổng thanh toán Pay2S Gateway</option>
              </select>
            </label>
            <label className="text-xs font-semibold">
              Webhook Bearer Token (lấy từ Pay2S → Webhook)
              <input
                type="password"
                value={pay2s.webhook_token}
                onChange={(e) => setPay2s({ ...pay2s, webhook_token: e.target.value })}
                placeholder="Dán Token Webhook Pay2S"
                className="mt-1 h-10 w-full rounded-xl border px-3 font-mono text-sm"
              />
            </label>
          </div>

          {pay2s.mode === "gateway" && (
            <div className="grid gap-3 rounded-2xl border bg-muted/20 p-4 sm:grid-cols-3">
              <label className="text-xs font-semibold">
                Partner Code
                <input value={pay2s.partner_code} onChange={(e) => setPay2s({ ...pay2s, partner_code: e.target.value })} className="mt-1 h-10 w-full rounded-xl border bg-card px-3 font-mono text-sm" />
              </label>
              <label className="text-xs font-semibold">
                Access Key
                <input value={pay2s.access_key} onChange={(e) => setPay2s({ ...pay2s, access_key: e.target.value })} className="mt-1 h-10 w-full rounded-xl border bg-card px-3 font-mono text-sm" />
              </label>
              <label className="text-xs font-semibold">
                Secret Key
                <input type="password" value={pay2s.secret_key} onChange={(e) => setPay2s({ ...pay2s, secret_key: e.target.value })} className="mt-1 h-10 w-full rounded-xl border bg-card px-3 font-mono text-sm" />
              </label>
            </div>
          )}
        </div>

        <h2 className="border-t pt-5 text-base font-bold">3. Thông tin thương hiệu trên Báo giá</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Tên đơn vị / Thương hiệu
            <input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Số Zalo hỗ trợ
            <input value={company.zalo} onChange={(e) => setCompany({ ...company, zalo: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Link Zalo
            <input value={company.zalo_url} onChange={(e) => setCompany({ ...company, zalo_url: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Website
            <input value={company.website ?? ""} onChange={(e) => setCompany({ ...company, website: e.target.value })} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Lưu cấu hình
        </button>
      </form>

      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-4 text-base font-bold">Quản lý Phân quyền Tài khoản (RBAC)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="py-2 pr-4">Họ tên</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 text-right">Vai trò</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-medium">{u.full_name || "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{u.email}</td>
                  <td className="py-3 text-right">
                    <select
                      value={u.role}
                      onChange={(e) => void changeRole(u.id, e.target.value as Role)}
                      className="h-9 rounded-xl border bg-background px-2.5 text-xs font-semibold"
                    >
                      <option value="customer">Customer</option>
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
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
