"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FileSpreadsheet, FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { formatVND } from "@/lib/format";
import type { Product } from "@/types/catalog";
import type { Quotation, QuotationItem } from "@/types/quotation";

export default function AdminQuotationsPage() {
  const { profile } = useAuth();
  const canDelete = profile?.role === "super_admin" || profile?.role === "admin";

  const [products, setProducts] = useState<Product[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [title, setTitle] = useState("Báo giá tài khoản số & phần mềm bản quyền");
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [discount, setDiscount] = useState(0);
  const [validUntil, setValidUntil] = useState("");
  const [note, setNote] = useState("Giá đã bao gồm bảo hành trọn thời gian sử dụng.");
  const [items, setItems] = useState<QuotationItem[]>([{ name: "", variant: "", unit_price: 0, quantity: 1 }]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, qRes] = await Promise.all([fetch("/api/admin/products"), fetch("/api/admin/quotations")]);
    const pData = (await pRes.json()) as { products?: Product[] };
    const qData = (await qRes.json()) as { quotations?: Quotation[] };
    setProducts(pData.products ?? []);
    setQuotations(qData.quotations ?? []);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  function addFromCatalog(variantId: string) {
    for (const p of products) {
      const v = p.variants.find((x) => x.id === variantId);
      if (v) {
        setItems((prev) => [
          ...prev.filter((i) => i.name.trim() !== ""),
          { name: p.name, variant: v.name, unit_price: v.sale_price, quantity: 1 },
        ]);
        return;
      }
    }
  }

  const subtotal = items.reduce((s, i) => s + (Number(i.unit_price) || 0) * Math.max(1, Number(i.quantity) || 1), 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch("/api/admin/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        customer_name: customerName,
        customer_contact: customerContact,
        items,
        discount_amount: discount,
        valid_until: validUntil || null,
        note,
      }),
    });
    setSaving(false);
    const data = (await res.json()) as { quotation?: Quotation; error?: string };
    if (res.ok && data.quotation) {
      setMsg(`Đã tạo báo giá ${data.quotation.quote_code}`);
      setCustomerName("");
      setCustomerContact("");
      setDiscount(0);
      setItems([{ name: "", variant: "", unit_price: 0, quantity: 1 }]);
      await load();
    } else {
      setMsg(data.error ?? "Không thể tạo báo giá.");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xóa báo giá này?")) return;
    await fetch(`/api/admin/quotations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Hệ thống Tạo Báo giá &amp; Hóa đơn</h1>
        <p className="text-sm text-muted-foreground">Tạo báo giá chuẩn doanh nghiệp, chia sẻ link Web hoặc xuất ngay PDF / Excel.</p>
      </div>

      <form onSubmit={handleCreate} className="space-y-5 rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="text-base font-bold">Tạo báo giá mới</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Tiêu đề báo giá
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Tên khách hàng / Doanh nghiệp *
            <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Anh Minh / Công ty ABC" className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Liên hệ (SĐT / Zalo / Email)
            <input value={customerContact} onChange={(e) => setCustomerContact(e.target.value)} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Hiệu lực đến ngày
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="mt-1 h-10 w-full rounded-xl border px-3 text-sm" />
          </label>
        </div>

        <div className="space-y-2.5 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold">Danh sách sản phẩm</span>
            <div className="flex flex-wrap gap-2">
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addFromCatalog(e.target.value);
                    e.target.value = "";
                  }
                }}
                className="h-9 rounded-xl border bg-background px-3 text-xs font-semibold"
              >
                <option value="">+ Chọn nhanh từ kho sản phẩm...</option>
                {products.map((p) =>
                  p.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {p.name} — {v.name} ({formatVND(v.sale_price)})
                    </option>
                  )),
                )}
              </select>
              <button
                type="button"
                onClick={() => setItems([...items, { name: "", variant: "", unit_price: 0, quantity: 1 }])}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                <Plus className="size-3.5" /> Dòng tùy chỉnh
              </button>
            </div>
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <input
                required
                placeholder="Tên sản phẩm"
                value={item.name}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, name: e.target.value };
                  setItems(next);
                }}
                className="col-span-4 h-9 rounded-xl border px-3 text-xs"
              />
              <input
                placeholder="Gói / Thời hạn"
                value={item.variant}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, variant: e.target.value };
                  setItems(next);
                }}
                className="col-span-3 h-9 rounded-xl border px-3 text-xs"
              />
              <input
                type="number"
                min={1}
                placeholder="SL"
                value={item.quantity}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, quantity: Number(e.target.value) };
                  setItems(next);
                }}
                className="col-span-1 h-9 rounded-xl border px-2 text-center text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder="Đơn giá"
                value={item.unit_price}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, unit_price: Number(e.target.value) };
                  setItems(next);
                }}
                className="col-span-3 h-9 rounded-xl border px-3 text-right text-xs font-semibold"
              />
              <button
                type="button"
                onClick={() => setItems(items.filter((_, i) => i !== idx))}
                className="col-span-1 grid place-items-center rounded-xl text-hot hover:bg-hot/10"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Ghi chú báo giá
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm" />
          </label>
          <div className="space-y-2 rounded-2xl bg-muted/40 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tạm tính</span>
              <span className="font-semibold tabular-nums">{formatVND(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Chiết khấu (VND)</span>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="h-8 w-32 rounded-lg border bg-card px-2 text-right text-xs font-semibold"
              />
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-extrabold">
              <span>Tổng thanh toán</span>
              <span className="text-brand tabular-nums">{formatVND(total)}</span>
            </div>
          </div>
        </div>

        {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground shadow-card hover:opacity-90 disabled:opacity-60"
        >
          {saving && <Loader2 className="size-4 animate-spin" />} Tạo báo giá
        </button>
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-bold">Danh sách báo giá đã tạo</h2>
        {quotations.length === 0 ? (
          <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">Chưa có báo giá nào.</p>
        ) : (
          quotations.map((q) => (
            <div key={q.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-4 shadow-card">
              <div>
                <p className="font-mono text-sm font-extrabold text-brand">{q.quote_code}</p>
                <p className="text-sm font-semibold">{q.customer_name} — {q.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(q.created_at).toLocaleString("vi-VN")} • Tổng:{" "}
                  <strong className="text-foreground">{formatVND(q.total_amount)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/bao-gia/${encodeURIComponent(q.quote_code)}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold hover:bg-muted"
                >
                  <ExternalLink className="size-3.5" /> Link Web
                </Link>
                <a
                  href={`/api/quotations/${encodeURIComponent(q.quote_code)}/pdf`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-brand-foreground"
                >
                  <FileText className="size-3.5" /> PDF
                </a>
                <a
                  href={`/api/quotations/${encodeURIComponent(q.quote_code)}/excel`}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <FileSpreadsheet className="size-3.5" /> Excel
                </a>
                {canDelete && (
                  <button onClick={() => void handleDelete(q.id)} className="rounded-xl p-2 text-hot hover:bg-hot/10">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
