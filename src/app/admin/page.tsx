"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, DollarSign, ReceiptText } from "lucide-react";
import { formatVND } from "@/lib/format";
import { ORDER_STATUS_META, type OrderStatus } from "@/types/order";

interface DashboardData {
  stats: {
    totalOrders: number;
    revenue: number;
    pendingCount: number;
    processingCount: number;
    completedCount: number;
  };
  chart: { date: string; label: string; revenue: number; count: number }[];
  recentOrders: {
    id: string;
    ticket_code: string;
    customer_name: string;
    customer_email: string;
    total_amount: number;
    status: OrderStatus;
    created_at: string;
  }[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((d: DashboardData & { error?: string }) => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch(() => setError("Không thể tải dữ liệu thống kê."));
  }, []);

  if (error) return <div className="rounded-2xl border bg-card p-6 text-sm text-hot">{error}</div>;
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const maxRev = Math.max(1, ...data.chart.map((c) => c.revenue));

  const cards = [
    { label: "Doanh thu ghi nhận", value: formatVND(data.stats.revenue), icon: DollarSign, cls: "bg-brand-soft text-brand" },
    { label: "Cần xử lý ngay", value: String(data.stats.processingCount), icon: Clock, cls: "bg-blue-100 text-blue-700" },
    { label: "Chờ thanh toán", value: String(data.stats.pendingCount), icon: ReceiptText, cls: "bg-amber-100 text-amber-700" },
    { label: "Đã hoàn thành", value: String(data.stats.completedCount), icon: CheckCircle2, cls: "bg-emerald-100 text-emerald-700" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Tổng quan hệ thống</h1>
        <p className="text-sm text-muted-foreground">Theo dõi doanh thu và trạng thái xử lý Ticket theo thời gian thực.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="rounded-2xl border bg-card p-5 shadow-card">
            <span className={`inline-grid size-10 place-items-center rounded-xl ${cls}`}>
              <Icon className="size-5" />
            </span>
            <p className="mt-3 text-xs font-medium text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums sm:text-2xl">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="mb-5 text-base font-bold">Doanh thu 7 ngày gần nhất</h2>
        <div className="grid h-48 grid-cols-7 items-end gap-3">
          {data.chart.map((d) => {
            const pct = Math.max(6, Math.round((d.revenue / maxRev) * 100));
            return (
              <div key={d.date} className="flex h-full flex-col items-center justify-end gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {d.revenue > 0 ? `${Math.round(d.revenue / 1000)}k` : "0"}
                </span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    title={`${d.label}: ${formatVND(d.revenue)} (${d.count} đơn)`}
                    style={{ height: `${pct}%` }}
                    className="w-full rounded-t-xl bg-gradient-to-t from-brand to-[oklch(0.62_0.2_300)] transition-all"
                  />
                </div>
                <span className="text-xs font-medium text-muted-foreground">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-3xl border bg-card p-6 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">Đơn hàng gần đây</h2>
          <Link href="/admin/don-hang" className="text-xs font-semibold text-brand hover:underline">
            Xem tất cả
          </Link>
        </div>
        {data.recentOrders.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Chưa có đơn hàng nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-4">Mã Ticket</th>
                  <th className="py-2 pr-4">Khách hàng</th>
                  <th className="py-2 pr-4 text-right">Tổng tiền</th>
                  <th className="py-2 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-bold text-brand">{o.ticket_code}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{o.customer_name}</p>
                      <p className="text-xs text-muted-foreground">{o.customer_email}</p>
                    </td>
                    <td className="py-3 pr-4 text-right font-bold tabular-nums">{formatVND(o.total_amount)}</td>
                    <td className="py-3 text-right">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${ORDER_STATUS_META[o.status].cls}`}>
                        {ORDER_STATUS_META[o.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
