import { CouponManager } from "@/components/admin/coupon-manager";

export default function AdminCouponsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Mã giảm giá</h1>
        <p className="text-sm text-muted-foreground">
          Tạo mã khuyến mãi 5 ký tự áp dụng riêng cho hệ thống chính taikhoansogiasi.
        </p>
      </div>
      <CouponManager endpoint="/api/admin/coupons" mode="main" />
    </div>
  );
}
