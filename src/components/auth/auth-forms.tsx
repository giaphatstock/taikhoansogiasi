"use client";

import { useEffect } from "react";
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

  // Pre-warm fingerprint while the user types credentials so submit has 0ms delay
  useEffect(() => {
    void collectClientFingerprint();
  }, []);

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
        void refreshAuth();
        router.replace(safeNext);
        return null;
      }}
    />
  );
}

export function RegisterForm() {
  const router = useRouter();
  const { refreshAuth } = useAuth();

  useEffect(() => {
    void collectClientFingerprint();
  }, []);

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
        void refreshAuth();
        router.replace("/");
        return null;
      }}
    />
  );
}
