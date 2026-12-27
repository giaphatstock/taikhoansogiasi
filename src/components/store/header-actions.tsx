"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, LogOut, PackageSearch, ShoppingCart, User } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { useAuth } from "@/components/auth/auth-provider";

function AccountMenu() {
  const { user, profile, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [isPartner, setIsPartner] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/partner/check")
      .then((r) => r.json())
      .then((d: { isPartner?: boolean }) => {
        if (active) setIsPartner(Boolean(d.isPartner));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) return <span className="skeleton ml-1 h-10 w-24 rounded-full" />;

  if (!user) {
    return (
      <Link
        href="/dang-nhap"
        className="ml-1 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition hover:opacity-90"
      >
        <User className="size-4" /> <span className="hidden sm:inline">Đăng nhập</span>
      </Link>
    );
  }

  const name = profile?.full_name || user.email || "Tài khoản";
  const isPartnerSite = Boolean(process.env.NEXT_PUBLIC_PARTNER_SLUG);
  const isStaff = !isPartnerSite && profile && profile.role !== "customer";

  return (
    <div ref={ref} className="relative ml-1">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu tài khoản"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 transition hover:shadow-card"
      >
        <span className="grid size-8 place-items-center rounded-full bg-brand text-sm font-bold text-brand-foreground">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-28 truncate text-sm font-medium sm:block">{name}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border bg-card py-1 shadow-pop">
          <div className="border-b px-4 py-3">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          {isStaff && (
            <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm transition hover:bg-brand-soft">
              <LayoutDashboard className="size-4" /> Quản trị
            </Link>
          )}
          {isPartner && (
            <Link href="/doi-tac" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm transition hover:bg-brand-soft">
              <LayoutDashboard className="size-4 text-brand" /> Kênh Đối tác
            </Link>
          )}
          <Link href="/tra-cuu" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm transition hover:bg-brand-soft">
            <PackageSearch className="size-4" /> Đơn hàng của tôi
          </Link>
          <button onClick={signOut} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-hot transition hover:bg-hot/5">
            <LogOut className="size-4" /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

export function HeaderActions() {
  const { count, open } = useCart();
  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/tra-cuu"
        className="hidden items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition hover:bg-muted md:inline-flex"
      >
        <PackageSearch className="size-4" /> Tra cứu đơn
      </Link>
      <Link href="/tra-cuu" aria-label="Tra cứu đơn hàng" className="rounded-full p-2.5 transition hover:bg-muted md:hidden">
        <PackageSearch className="size-5" />
      </Link>
      <button onClick={open} aria-label="Mở giỏ hàng" className="relative rounded-full p-2.5 transition hover:bg-muted">
        <ShoppingCart className="size-5" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-hot px-1 text-[11px] font-bold leading-5 text-white">
            {count}
          </span>
        )}
      </button>
      <AccountMenu />
    </div>
  );
}
