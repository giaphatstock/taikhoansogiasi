"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AuthForm } from "./auth-form";
import { useAuth } from "./auth-provider";
import { collectClientFingerprint } from "@/lib/client-fingerprint";

export function LoginForm() {
  const router = useRouter();
  const { refreshAuth } = useAuth();
  const params = useSearchParams();
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  return (
    <AuthForm
      mode="login"
      onSubmit={async ({ email, password }) => {
        const fp = await collectClientFingerprint();
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, fp }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return data.error ?? "Email hoặc mật khẩu không đúng.";
        await refreshAuth();
        router.replace(safeNext);
        router.refresh();
        return null;
      }}
    />
  );
}

export function RegisterForm() {
  const router = useRouter();
  const { refreshAuth } = useAuth();
  return (
    <AuthForm
      mode="register"
      onSubmit={async ({ email, password, fullName }) => {
        const fp = await collectClientFingerprint();
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, fullName, fp }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) return data.error ?? "Không thể đăng ký tài khoản.";

        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, fp }),
        });
        if (!loginRes.ok) return "Tạo tài khoản thành công! Vui lòng đăng nhập.";
        await refreshAuth();
        router.replace("/");
        router.refresh();
        return null;
      }}
    />
  );
}
