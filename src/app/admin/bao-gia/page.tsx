"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { QuotationManager } from "@/components/admin/quotation-manager";

export default function AdminQuotationsPage() {
  const { profile } = useAuth();
  const canDelete = profile?.role === "super_admin" || profile?.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Hệ thống Tạo Báo giá &amp; Bảng giá</h1>
        <p className="text-sm text-muted-foreground">
          Chỉ chọn các sản phẩm đang sẵn hàng. Hỗ trợ 2 mẫu: Báo giá quảng cáo (chỉ ghi giá bán) và Báo giá cho khách (có số lượng &amp; tổng cộng).
        </p>
      </div>
      <QuotationManager
        mode="admin"
        quotationsEndpoint="/api/admin/quotations"
        productsEndpoint="/api/admin/products"
        canDelete={canDelete}
      />
    </div>
  );
}
