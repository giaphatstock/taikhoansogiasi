import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data: orders } = await admin
    .from("orders")
    .select("id, ticket_code, customer_name, customer_email, total_amount, status, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  const list = (orders ?? []).map((o) => ({ ...o, total_amount: Number(o.total_amount) }));
  const revenue = list
    .filter((o) => o.status === "completed" || o.status === "paid_processing")
    .reduce((s, o) => s + o.total_amount, 0);
  const pendingCount = list.filter((o) => o.status === "pending_payment").length;
  const processingCount = list.filter((o) => o.status === "paid_processing").length;
  const completedCount = list.filter((o) => o.status === "completed").length;

  // Last 7 days revenue chart
  const days: { date: string; label: string; revenue: number; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    const dayOrders = list.filter(
      (o) => o.created_at.slice(0, 10) === key && (o.status === "completed" || o.status === "paid_processing"),
    );
    days.push({
      date: key,
      label,
      revenue: dayOrders.reduce((s, o) => s + o.total_amount, 0),
      count: dayOrders.length,
    });
  }

  return NextResponse.json({
    stats: {
      totalOrders: list.length,
      revenue,
      pendingCount,
      processingCount,
      completedCount,
    },
    chart: days,
    recentOrders: list.slice(0, 8),
  });
}
