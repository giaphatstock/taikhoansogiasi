import Link from "next/link";
import { KeyRound } from "lucide-react";
import { SocialButtons } from "./social-buttons";

interface Props {
  mode: "login" | "register";
  children: React.ReactNode;
}

export function AuthShell({ mode, children }: Props) {
  const isLogin = mode === "login";
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 py-12">
      <div className="w-full rounded-3xl border bg-card p-7 shadow-card sm:p-9">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-[oklch(0.6_0.2_310)] text-white">
          <KeyRound className="size-6" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{isLogin ? "Đăng nhập" : "Tạo tài khoản"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isLogin ? "Chào mừng bạn quay lại hệ thống." : "Đăng ký nhanh để theo dõi đơn hàng của bạn."}
        </p>
        <div className="mt-6"><SocialButtons /></div>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> hoặc dùng email <span className="h-px flex-1 bg-border" />
        </div>
        {children}
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isLogin ? (
            <>Chưa có tài khoản? <Link href="/dang-ky" className="font-semibold text-brand">Đăng ký</Link></>
          ) : (
            <>Đã có tài khoản? <Link href="/dang-nhap" className="font-semibold text-brand">Đăng nhập</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
