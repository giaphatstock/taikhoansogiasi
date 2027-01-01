import { redirect } from "next/navigation";
import { getCurrentActor } from "@/lib/auth/rbac";
import { getActiveSiteSlug } from "@/lib/coupons";
import { LuckyWheelAdminManager } from "@/components/admin/lucky-wheel-admin-manager";

export const dynamic = "force-dynamic";

export default async function AdminLuckyWheelPage() {
  const actor = await getCurrentActor(true);
  if (!actor || actor.role !== "super_admin" || getActiveSiteSlug() !== "main") {
    redirect("/admin");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Vòng quay may mắn (Super Admin)</h1>
        <p className="text-sm text-muted-foreground">
          Cấu hình độc quyền trên <span className="font-semibold text-foreground">taikhoansogiasi.shop</span>: chọn website hiển thị,
          giải thưởng, tỉ lệ trúng (%) riêng cho lượt miễn phí &amp; lượt mua hàng, giới hạn lượt và nhật ký chống gian lận IP/thiết bị.
        </p>
      </div>
      <LuckyWheelAdminManager />
    </div>
  );
}
