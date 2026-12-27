import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { timer } from "@/lib/timing";

interface DashboardStats {
  total: number;
  revenue: number;
  pending: number;
  processing: number;
  completed: number;
}

export async function GET() {
  const tm = timer();
  const auth = await tm.t("auth", () => requireRole(["super_admin", "admin", "staff"], { fast: true }));
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const since = new Date();
  since.setDate(since.getDate() - 6);
  const sinceKey = since.toISOString().slice(0, 10);

  const [statsRes, recentRes, chartRes] = await Promise.all([
    tm.t("db_stats", async () => admin.rpc("admin_dashboard_stats")),
    tm.t("db_recent", async () =>
      admin
        .from("orders")
        .select("id, ticket_code, customer_name, customer_email, total_amount, status, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
    ),
    tm.t("db_chart", async () =>
      admin
        .from("orders")
        .select("total_amount, created_at")
        .in("status", ["completed", "paid_processing"])
        .gte("created_at", `${sinceKey}T00:00:00Z`),
    ),
  ]);

  const s = (statsRes.data ?? {}) as Partial<DashboardStats>;
  const recentOrders = (recentRes.data ?? []).map((o) => ({ ...o, total_amount: Number(o.total_amount) }));
  const chartRows = (chartRes.data ?? []).map((o) => ({ ...o, total_amount: Number(o.total_amount) }));

  // Last 7 days revenue chart
  const days: { date: string; label: string; revenue: number; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    const dayOrders = chartRows.filter((o) => o.created_at.slice(0, 10) === key);
    days.push({
      date: key,
      label,
      revenue: dayOrders.reduce((sum, o) => sum + o.total_amount, 0),
      count: dayOrders.length,
    });
  }

  return NextResponse.json(
    {
      stats: {
        totalOrders: Number(s.total ?? 0),
        revenue: Number(s.revenue ?? 0),
        pendingCount: Number(s.pending ?? 0),
        processingCount: Number(s.processing ?? 0),
        completedCount: Number(s.completed ?? 0),
      },
      chart: days,
      recentOrders,
    },
    { headers: tm.headers() },
  );
}
