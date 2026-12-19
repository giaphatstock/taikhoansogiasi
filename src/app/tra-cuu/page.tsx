import type { Metadata } from "next";
import { PackageSearch } from "lucide-react";

export const metadata: Metadata = { title: "Tra cứu đơn hàng" };

/** Phase 1 UI shell. Wired to Supabase in Phase 3. */
export default function TrackPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-14">
      <div className="rounded-3xl border bg-card p-7 shadow-card sm:p-9">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <PackageSearch className="size-7" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Tra cứu đơn hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhập mã Ticket và email đã dùng khi đặt hàng.</p>
        <form className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Mã Ticket
            <input name="ticket_code" placeholder="TK-20261219-XXXX" className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10" />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input name="email" type="email" placeholder="email@cua-ban.com" className="mt-1.5 h-12 w-full rounded-xl border bg-background px-4 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10" />
          </label>
          <button type="button" className="h-12 w-full rounded-xl bg-brand font-semibold text-brand-foreground shadow-card transition hover:opacity-90">
            Tra cứu
          </button>
        </form>
      </div>
    </div>
  );
}
