import { AffiliateAdminManager } from "@/components/admin/affiliate-admin-manager";

export default function AdminAffiliatePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Affiliate khách hàng</h1>
        <p className="text-sm text-muted-foreground">
          Cài đặt mức thưởng đơn đầu, % từ đơn thứ 2 và duyệt lệnh rút tiền Affiliate riêng cho taikhoansogiasi.
        </p>
      </div>
      <AffiliateAdminManager endpoint="/api/admin/affiliate" storeLabel="HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ" />
    </div>
  );
}
