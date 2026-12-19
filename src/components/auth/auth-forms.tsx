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
        const { data, error } = await createClient().auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) return error.message;
        if (!data.session) return "Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản rồi đăng nhập.";
        router.replace("/");
        router.refresh();
        return null;
      }}
    />
  );
}
