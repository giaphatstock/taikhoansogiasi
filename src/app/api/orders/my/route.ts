import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ orders: [] });
  }

  const { data, error } = await supabase
    .from("orders")
    .select("id, ticket_code, customer_name, customer_email, total_amount, status, created_at, order_items(*)")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) return NextResponse.json({ orders: [] });
  const orders = (data ?? []).map(({ order_items, ...rest }) => ({
    ...rest,
    total_amount: Number(rest.total_amount),
    items: order_items ?? [],
  }));
  return NextResponse.json({ orders });
}
