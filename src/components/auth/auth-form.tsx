"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

interface Props {
  mode: "login" | "register";
  /** Supabase wiring is added in Phase 2. Must resolve to an error message or null. */
  onSubmit?: (values: { email: string; password: string; fullName: string }) => Promise<string | null>;
}

const field =
  "mt-1.5 h-12 w-full rounded-xl border bg-background px-4 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";

export function AuthForm({ mode, onSubmit }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isLogin = mode === "login";

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        setLoading(true);
        const msg = onSubmit
          ? await onSubmit({
              email: String(fd.get("email") ?? ""),
              password: String(fd.get("password") ?? ""),
              fullName: String(fd.get("full_name") ?? ""),
            })
          : "Chức năng đăng nhập chưa được kết nối.";
        setLoading(false);
        if (msg) setError(msg);
      }}
    >
      {!isLogin && (
        <label className="block text-sm font-medium">
          Họ và tên
          <input name="full_name" required autoComplete="name" className={field} placeholder="Nguyễn Văn A" />
        </label>
      )}
      <label className="block text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="email" className={field} placeholder="email@cua-ban.com" />
      </label>
      <label className="block text-sm font-medium">
        Mật khẩu
        <input name="password" type="password" required minLength={6} autoComplete={isLogin ? "current-password" : "new-password"} className={field} placeholder="Tối thiểu 6 ký tự" />
      </label>
      {error && (
        <p
          role="alert"
          className={`rounded-lg px-3 py-2 text-sm ${error.startsWith("Đăng ký thành công") ? "bg-success/10 text-success" : "bg-hot/10 text-hot"}`}
        >
          {error}
        </p>
      )}
      <button disabled={loading} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition hover:opacity-90 disabled:opacity-60">
        {loading && <Loader2 className="size-4 animate-spin" />} {isLogin ? "Đăng nhập" : "Tạo tài khoản"}
      </button>
    </form>
  );
}
