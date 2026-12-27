"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Gift, LayoutDashboard, LogOut, PackageSearch, ShoppingCart, User } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { useAuth } from "@/components/auth/auth-provider";

function AccountMenu() {
  const { user, profile, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [isPartner, setIsPartner] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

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

  if (loading) {
    return <span className="skeleton ml-1 h-10 w-10 shrink-0 rounded-full sm:w-[132px]" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <Link
        href="/dang-nhap"
        className="ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-[132px] sm:px-4"
      >
        <User className="size-4 shrink-0" aria-hidden /> <span className="hidden sm:inline">Đăng nhập</span>
      </Link>
    );
  }

  const name = profile?.full_name || user.email || "Tài khoản";
  const isPartnerSite = Boolean(process.env.NEXT_PUBLIC_PARTNER_SLUG);
  const isStaff = !isPartnerSite && profile && profile.role !== "customer";

  return (
    <div ref={ref} className="relative ml-1 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu tài khoản"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="flex h-10 w-10 items-center justify-center gap-2 overflow-hidden rounded-full border bg-card p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-[132px] sm:justify-start sm:pl-1 sm:pr-3"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-brand-foreground">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden min-w-0 flex-1 truncate text-left text-sm font-medium sm:block">{name}</span>
      </button>
      <div
        id={menuId}
        role="menu"
        aria-hidden={!open}
        inert={!open}
        className={`absolute right-0 top-full z-50 mt-2 w-56 origin-top-right overflow-hidden rounded-2xl border bg-card py-1 shadow-pop transition-[transform,opacity] duration-150 ${
          open ? "visible translate-y-0 scale-100 opacity-100" : "pointer-events-none invisible -translate-y-1 scale-95 opacity-0"
        }`}
      >
        <div className="border-b px-4 py-3">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        {isStaff && (
          <Link
            role="menuitem"
            href="/admin"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
          >
            <LayoutDashboard className="size-4" aria-hidden /> Quản trị
          </Link>
        )}
        {isPartner && (
          <Link
            role="menuitem"
            href="/doi-tac"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
          >
            <LayoutDashboard className="size-4 text-brand" aria-hidden /> Kênh Đối tác
          </Link>
        )}
        <Link
          role="menuitem"
          href="/affiliate"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
        >
          <Gift className="size-4 text-brand" aria-hidden /> Affiliate / Giới thiệu
        </Link>
        <Link
          role="menuitem"
          href="/tra-cuu"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
        >
          <PackageSearch className="size-4" aria-hidden /> Đơn hàng của tôi
        </Link>
        <button
          type="button"
          role="menuitem"
          onClick={signOut}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-hot hover:bg-hot/5 focus-visible:bg-hot/5 focus-visible:outline-none"
        >
          <LogOut className="size-4" aria-hidden /> Đăng xuất
        </button>
      </div>
    </div>
  );
}

export function HeaderActions() {
  const { count, open } = useCart();
  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/tra-cuu"
        className="hidden items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
      >
        <PackageSearch className="size-4" aria-hidden /> Tra cứu đơn
      </Link>
      <Link
        href="/tra-cuu"
        aria-label="Tra cứu đơn hàng"
        className="rounded-full p-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
      >
        <PackageSearch className="size-5" aria-hidden />
      </Link>
      <button
        type="button"
        onClick={open}
        aria-label={count > 0 ? `Mở giỏ hàng (${count} sản phẩm)` : "Mở giỏ hàng"}
        className="relative rounded-full p-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ShoppingCart className="size-5" aria-hidden />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-hot px-1 text-[11px] font-bold leading-5 text-white tabular-nums">
            {count}
          </span>
        )}
      </button>
      <AccountMenu />
    </div>
  );
}
