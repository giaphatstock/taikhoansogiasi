"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Gift, Handshake, Image as ImageIcon, LayoutDashboard, Package, ReceiptText, Settings, Shield, Sparkles, Store, TicketPercent } from "lucide-react";
import type { Role } from "@/components/auth/auth-provider";

const navItems = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard, roles: ["super_admin", "admin", "staff"] as Role[] },
  { href: "/admin/don-hang", label: "Ticket Đơn hàng", icon: ReceiptText, roles: ["super_admin", "admin", "staff"] as Role[] },
  { href: "/admin/san-pham", label: "Sản phẩm & Giá", icon: Package, roles: ["super_admin", "admin", "staff"] as Role[] },
  { href: "/admin/ma-giam-gia", label: "Mã giảm giá", icon: TicketPercent, roles: ["super_admin", "admin"] as Role[] },
  { href: "/admin/affiliate", label: "Affiliate khách hàng", icon: Gift, roles: ["super_admin", "admin"] as Role[] },
  { href: "/admin/vong-quay", label: "Vòng quay may mắn", icon: Sparkles, roles: ["super_admin"] as Role[] },
  { href: "/admin/banner", label: "Banner trang chủ", icon: ImageIcon, roles: ["super_admin", "admin"] as Role[] },
  { href: "/admin/bao-gia", label: "Báo giá & Hóa đơn", icon: FileText, roles: ["super_admin", "admin", "staff"] as Role[] },
  { href: "/admin/doi-tac", label: "Đối tác & Rút tiền", icon: Handshake, roles: ["super_admin", "admin"] as Role[] },
  { href: "/admin/cai-dat", label: "Phân quyền & Cài đặt", icon: Settings, roles: ["super_admin"] as Role[] },
];

const roleLabel: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  staff: "Nhân viên",
  customer: "Khách hàng",
};

export function AdminShell({
  role,
  actorName,
  children,
}: {
  role: Role;
  actorName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const visible = navItems.filter((n) => n.roles.includes(role));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:px-6">
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="h-fit rounded-3xl border bg-card p-4 shadow-card">
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground">
              <Shield className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{actorName}</p>
              <p className="text-xs font-semibold text-brand">{roleLabel[role]}</p>
            </div>
          </div>

          <nav className="space-y-1">
            {visible.map(({ href, label, icon: Icon }) => {
              const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active ? "bg-brand text-brand-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4" /> {label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t pt-3">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Store className="size-4" /> Về trang bán hàng
            </Link>
          </div>
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
