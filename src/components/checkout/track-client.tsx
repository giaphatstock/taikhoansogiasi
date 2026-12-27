"use client";

import { useEffect, useState } from "react";
import { Loader2, PackageSearch } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import type { Order } from "@/types/order";
import { TrackOrderHistory, TrackOrderResult } from "./track-panels";

export function TrackClient() {
  const { user } = useAuth();
  const [ticketCode, setTicketCode] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Order | null>(null);
  const [myOrders, setMyOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/orders/my")
      .then((r) => r.json())
      .then((d: { orders?: Order[] }) => {
        if (active) setMyOrders(d.orders ?? []);
      })
      .catch(() => {
        if (active) setMyOrders([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_code: ticketCode, email }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? "Không tìm thấy đơn hàng.");
      } else {
        setResult(data.order);
      }
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-10 px-4 py-12">
      <div className="mx-auto max-w-lg rounded-3xl border bg-card p-7 shadow-card sm:p-9">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <PackageSearch className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Tra cứu đơn hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhập mã Ticket và email đã dùng khi đặt hàng.</p>
        <form onSubmit={handleLookup} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Mã Ticket
            <input
              required
              value={ticketCode}
              onChange={(e) => setTicketCode(e.target.value)}
              placeholder="TK-20261219-XXXX"
              className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 font-mono uppercase outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@cua-ban.com"
              className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-xl bg-hot/10 px-3.5 py-2.5 text-sm font-medium text-hot">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden />} Tra cứu
          </button>
        </form>
      </div>

      <div aria-live="polite">{result && <TrackOrderResult order={result} />}</div>

      {user && <TrackOrderHistory orders={myOrders} />}
    </div>
  );
}
