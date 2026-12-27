"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AuthForm } from "./auth-form";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  return (
    <AuthForm
      mode="login"
      onSubmit={async ({ email, password }) => {
        const { error } = await createClient().auth.signInWithPassword({ email, password });
        if (error) {
          return error.message.toLowerCase().includes("invalid")
            ? "Email hoặc mật khẩu không đúng."
            : error.message.toLowerCase().includes("confirm")
              ? "Email chưa được xác nhận. Vui lòng kiểm tra hộp thư."
              : error.message;
        }
        router.replace(safeNext);
        router.refresh();
        return null;
      }}
    />
  );
}

export function RegisterForm() {
  const router = useRouter();
  return (
    <AuthForm
      mode="register"
      onSubmit={async ({ email, password, fullName }) => {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, fullName }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return data.error ?? "Không thể đăng ký tài khoản.";

        const { error } = await createClient().auth.signInWithPassword({ email, password });
        if (error) return "Tạo tài khoản thành công! Vui lòng đăng nhập.";
        router.replace("/");
        router.refresh();
        return null;
      }}
    />
  );
}
