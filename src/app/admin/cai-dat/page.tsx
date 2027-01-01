"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, Save } from "lucide-react";
import type { Role } from "@/components/auth/auth-provider";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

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
  const [sepayKey, setSepayKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncingTg, setSyncingTg] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [uRes, sRes] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/settings")]);
    if (uRes.status === 403) {
      setError("Chỉ Super Admin mới có quyền truy cập trang này.");
      return;
    }
    const uData = (await uRes.json()) as { users?: UserRow[] };
    const sData = (await sRes.json()) as {
      vietqr?: VietQRConfig;
      company?: CompanyConfig;
      sepay?: { api_key?: string };
    };
    setUsers(uData.users ?? []);
    if (sData.vietqr) setVietqr(sData.vietqr);
    if (sData.company) setCompany(sData.company);
    if (sData.sepay?.api_key !== undefined) setSepayKey(sData.sepay.api_key);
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

  async function syncTelegramWebhook() {
    setSyncingTg(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/telegram/sync-webhook", { method: "POST" });
      const d = (await res.json()) as { ok?: boolean; webhookUrl?: string; error?: string };
      setMsg(res.ok && d.ok ? `Đã đồng bộ Telegram Webhook → ${d.webhookUrl}` : (d.error ?? "Lỗi đồng bộ Telegram Webhook."));
    } catch {
      setMsg("Không thể kết nối tới API đồng bộ Telegram.");
    } finally {
      setSyncingTg(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vietqr, company, sepay: { api_key: sepayKey.trim() } }),
    });
    setSaving(false);
    setMsg(res.ok ? "Đã lưu cấu hình ngân hàng & SePay." : "Lỗi lưu cấu hình.");
  }

  if (error) return <div className="rounded-2xl border bg-card p-6 text-sm text-hot">{error}</div>;

  const rawSite = (company.website || "https://taikhoansogiasi.shop").trim().replace(/\/$/, "");
  const origin = /^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Phân quyền &amp; Cài đặt hệ thống</h1>
        <p className="text-sm text-muted-foreground">Cấu hình ngân hàng VietQR, xác nhận chuyển khoản tự động SePay và phân quyền.</p>
      </div>

      {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

      <form onSubmit={saveSettings} className="space-y-6 rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="text-base font-bold">1. Cấu hình Ngân hàng VietQR</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-semibold">
            Mã ngân hàng (VD: TCB, MB, VCB, ACB)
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
            <h2 className="text-base font-bold">2. Xác nhận chuyển khoản tự động SePay (Techcombank, MB, ACB, VCB...)</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Khách không thể bấm xác nhận giả. Đơn hàng chỉ tự động duyệt khi SePay báo tiền thực sự vào tài khoản đúng số tiền và mã Ticket.
            </p>
          </div>

          <CopyLine label="Webhook URL (dán vào SePay → Tích hợp WebHooks)" value={`${origin}/api/payment/sepay/webhook`} />

          <label className="block text-xs font-semibold">
            SePay Webhook API Key (chọn kiểu chứng thực &quot;API Key&quot; trên SePay và dán cùng 1 chuỗi bí mật vào cả 2 bên)
            <input
              type="password"
              value={sepayKey}
              onChange={(e) => setSepayKey(e.target.value)}
              placeholder="VD: sepay_secret_aigiasi_2026"
              className="mt-1 h-10 w-full rounded-xl border px-3 font-mono text-sm"
            />
          </label>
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

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-card"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Lưu cấu hình
          </button>
          <button
            type="button"
            disabled={syncingTg}
            onClick={() => void syncTelegramWebhook()}
            className="inline-flex items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm font-semibold hover:border-brand hover:text-brand"
          >
            {syncingTg ? <Loader2 className="size-4 animate-spin" /> : null}
            🔄 Đồng bộ Telegram Bot Webhook
          </button>
        </div>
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
