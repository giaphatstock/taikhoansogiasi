"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Megaphone,
  Plus,
  Receipt,
  Search,
  Square,
  Trash2,
} from "lucide-react";
import { formatVND, removeDiacritics } from "@/lib/format";
import type { Product, ProductVariant } from "@/types/catalog";
import { getQuotationType, type Quotation, type QuotationItem, type QuotationType } from "@/types/quotation";

interface AvailableOption {
  variantId: string;
  productName: string;
  variantName: string;
  salePrice: number;
  stockStatus: ProductVariant["stock_status"];
}

export function QuotationManager({
  mode,
  quotationsEndpoint,
  productsEndpoint,
  canDelete,
  partnerBranding,
}: {
  mode: "admin" | "partner";
  quotationsEndpoint: string;
  productsEndpoint?: string;
  canDelete: boolean;
  partnerBranding?: {
    brandName: string;
    zaloPhone: string;
  };
}) {
  const defaultCustomerTitle = partnerBranding
    ? `Báo giá dịch vụ số — ${partnerBranding.brandName}`
    : "Báo giá tài khoản số & phần mềm bản quyền";
  const defaultCatalogTitle = partnerBranding
    ? `Bảng giá dịch vụ số — ${partnerBranding.brandName}`
    : "Bảng giá tài khoản số & phần mềm bản quyền";

  const [products, setProducts] = useState<Product[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [quoteType, setQuoteType] = useState<QuotationType>("customer");
  const [title, setTitle] = useState(defaultCustomerTitle);
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [discount, setDiscount] = useState(0);
  const [validUntil, setValidUntil] = useState("");
  const [note, setNote] = useState("Giá đã bao gồm bảo hành trọn thời gian sử dụng.");
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [pickerQuery, setPickerQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (productsEndpoint) {
      const [pRes, qRes] = await Promise.all([fetch(productsEndpoint), fetch(quotationsEndpoint)]);
      const pData = (await pRes.json()) as { products?: Product[] };
      const qData = (await qRes.json()) as { quotations?: Quotation[] };
      setProducts(pData.products ?? []);
      setQuotations(qData.quotations ?? []);
    } else {
      const res = await fetch(quotationsEndpoint);
      const data = (await res.json()) as { products?: Product[]; quotations?: Quotation[] };
      setProducts(data.products ?? []);
      setQuotations(data.quotations ?? []);
    }
  }, [productsEndpoint, quotationsEndpoint]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const availableOptions = useMemo<AvailableOption[]>(() => {
    const list: AvailableOption[] = [];
    for (const p of products) {
      if (!p.is_active) continue;
      for (const v of p.variants) {
        if (v.stock_status === "out_of_stock") continue;
        list.push({
          variantId: v.id,
          productName: p.name,
          variantName: v.name,
          salePrice: v.sale_price,
          stockStatus: v.stock_status,
        });
      }
    }
    return list;
  }, [products]);

  const filteredOptions = useMemo(() => {
    const q = removeDiacritics(pickerQuery.trim());
    if (!q) return availableOptions;
    return availableOptions.filter((o) => removeDiacritics(`${o.productName} ${o.variantName}`).includes(q));
  }, [availableOptions, pickerQuery]);

  const selectedVariantIds = useMemo(
    () => new Set(items.map((i) => i.variant_id).filter((id): id is string => Boolean(id))),
    [items],
  );

  const allAvailableSelected =
    availableOptions.length > 0 && availableOptions.every((o) => selectedVariantIds.has(o.variantId));

  function toggleOption(opt: AvailableOption) {
    if (selectedVariantIds.has(opt.variantId)) {
      setItems((prev) => prev.filter((i) => i.variant_id !== opt.variantId));
    } else {
      setItems((prev) => [
        ...prev,
        {
          variant_id: opt.variantId,
          name: opt.productName,
          variant: opt.variantName,
          unit_price: opt.salePrice,
          quantity: 1,
        },
      ]);
    }
  }

  function selectAllAvailable() {
    setItems((prev) => {
      const customRows = prev.filter((i) => !i.variant_id);
      const existingById = new Map(prev.filter((i) => i.variant_id).map((i) => [i.variant_id!, i]));
      const catalogRows: QuotationItem[] = availableOptions.map(
        (opt) =>
          existingById.get(opt.variantId) ?? {
            variant_id: opt.variantId,
            name: opt.productName,
            variant: opt.variantName,
            unit_price: opt.salePrice,
            quantity: 1,
          },
      );
      return [...catalogRows, ...customRows];
    });
  }

  function clearAllAvailable() {
    setItems((prev) => prev.filter((i) => !i.variant_id));
  }

  function switchType(next: QuotationType) {
    setQuoteType(next);
    if (next === "catalog" && title === defaultCustomerTitle) {
      setTitle(defaultCatalogTitle);
    } else if (next === "customer" && title === defaultCatalogTitle) {
      setTitle(defaultCustomerTitle);
    }
  }

  const subtotal = items.reduce((s, i) => s + (Number(i.unit_price) || 0) * Math.max(1, Number(i.quantity) || 1), 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (items.filter((i) => i.name.trim()).length === 0) {
      setMsg("Vui lòng tick chọn ít nhất 1 sản phẩm đang có hàng.");
      return;
    }
    setSaving(true);
    setMsg(null);
    const res = await fetch(quotationsEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quote_type: quoteType,
        title,
        customer_name: customerName,
        customer_contact: customerContact,
        items,
        discount_amount: quoteType === "catalog" ? 0 : discount,
        valid_until: validUntil || null,
        note,
      }),
    });
    setSaving(false);
    const data = (await res.json()) as { quotation?: Quotation; error?: string };
    if (res.ok && data.quotation) {
      setMsg(`Đã tạo ${quoteType === "catalog" ? "bảng giá quảng cáo" : "báo giá khách"} ${data.quotation.quote_code}`);
      setCustomerName("");
      setCustomerContact("");
      setDiscount(0);
      setItems([]);
      await load();
    } else {
      setMsg(data.error ?? "Không thể tạo báo giá.");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Xóa báo giá này?")) return;
    await fetch(`${quotationsEndpoint}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      {mode === "partner" && partnerBranding && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-brand/20 bg-brand-soft/60 p-4 text-xs leading-relaxed text-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-brand" />
          <div>
            <p className="font-bold">Báo giá được cá nhân hóa riêng cho cửa hàng của bạn:</p>
            <p className="mt-0.5">
              Tên đơn vị: <strong>{partnerBranding.brandName}</strong> • Zalo hỗ trợ:{" "}
              <strong>{partnerBranding.zaloPhone || "Chưa cập nhật (chỉnh ở mục Sản phẩm & Giá)"}</strong> • Giá sản phẩm: tự động lấy theo giá bán của shop.
            </p>
            <p className="mt-0.5">
              Thông tin thanh toán cố định trên báo giá: <strong>MB Bank — STK: 0764894250 — BUI GIA PHAT</strong>.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleCreate} className="space-y-5 rounded-3xl border bg-card p-6 shadow-card">
        <div className="space-y-2.5">
          <h2 className="text-base font-bold">1. Chọn loại báo giá</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => switchType("customer")}
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-opacity duration-150 ${
                quoteType === "customer"
                  ? "border-brand bg-brand-soft/80"
                  : "border-border bg-background hover:border-brand/40"
              }`}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand">
                <Receipt className="size-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">Báo giá cho khách</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Có cột số lượng, thành tiền, chiết khấu và dòng Tổng thanh toán.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => switchType("catalog")}
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-opacity duration-150 ${
                quoteType === "catalog"
                  ? "border-brand bg-brand-soft/80"
                  : "border-border bg-background hover:border-brand/40"
              }`}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700">
                <Megaphone className="size-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">Báo giá quảng cáo (Bảng giá)</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Chỉ liệt kê sản phẩm và đơn giá bán từng gói, không tính tổng cộng.
                </p>
              </div>
            </button>
          </div>
        </div>

        <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Tiêu đề
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
            />
          </label>
          <label className="text-xs font-semibold">
            {quoteType === "customer" ? "Tên khách hàng / Doanh nghiệp *" : "Đối tượng áp dụng (tùy chọn)"}
            <input
              required={quoteType === "customer"}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={quoteType === "customer" ? "Anh Minh / Công ty ABC" : "Để trống = Bảng giá công khai"}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
            />
          </label>
          {quoteType === "customer" && (
            <label className="text-xs font-semibold">
              Liên hệ (SĐT / Zalo / Email)
              <input
                value={customerContact}
                onChange={(e) => setCustomerContact(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
              />
            </label>
          )}
          <label className="text-xs font-semibold">
            Hiệu lực đến ngày
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
            />
          </label>
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">
                2. Tick chọn sản phẩm đang có hàng ({selectedVariantIds.size}/{availableOptions.length} gói sẵn hàng)
              </h2>
              <p className="text-xs text-muted-foreground">
                Các gói hết hàng tự động được ẩn để tránh báo giá nhầm.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={allAvailableSelected ? clearAllAvailable : selectAllAvailable}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand hover:opacity-85"
              >
                {allAvailableSelected ? <Square className="size-3.5" /> : <CheckSquare className="size-3.5" />}
                {allAvailableSelected ? "Bỏ chọn tất cả" : "Chọn tất cả (hàng đang sẵn)"}
              </button>
              <button
                type="button"
                onClick={() => setItems([...items, { name: "", variant: "", unit_price: 0, quantity: 1 }])}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                <Plus className="size-3.5" /> Dòng tùy chỉnh
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder="Lọc nhanh sản phẩm đang có hàng..."
              className="h-9 w-full rounded-xl border bg-background pl-9 pr-3 text-xs outline-none focus:border-brand"
            />
          </div>

          <div className="grid max-h-64 gap-2 overflow-y-auto rounded-2xl border bg-muted/25 p-3 sm:grid-cols-2">
            {filteredOptions.length === 0 ? (
              <p className="col-span-full py-6 text-center text-xs text-muted-foreground">
                Không có gói sản phẩm đang sẵn hàng phù hợp.
              </p>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedVariantIds.has(opt.variantId);
                return (
                  <label
                    key={opt.variantId}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-xs transition-opacity duration-150 ${
                      checked ? "border-brand bg-brand-soft/75" : "border-border bg-card hover:border-brand/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOption(opt)}
                      className="size-4 shrink-0 rounded accent-brand"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{opt.productName}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {opt.variantName}
                        {opt.stockStatus === "low_stock" && (
                          <span className="ml-1.5 font-semibold text-amber-700">• Sắp hết</span>
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-brand">
                      {formatVND(opt.salePrice)}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-xs font-bold text-muted-foreground">
              Danh sách sẽ xuất trong báo giá ({items.length} dòng — có thể chỉnh trực tiếp giá/tên):
            </p>
            {items.map((item, idx) => (
              <div key={item.variant_id ?? `custom-${idx}`} className="grid grid-cols-12 gap-2">
                <input
                  required
                  placeholder="Tên sản phẩm"
                  value={item.name}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, name: e.target.value };
                    setItems(next);
                  }}
                  className={`${quoteType === "catalog" ? "col-span-5" : "col-span-4"} h-9 rounded-xl border bg-background px-3 text-xs`}
                />
                <input
                  placeholder="Gói / Thời hạn"
                  value={item.variant}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, variant: e.target.value };
                    setItems(next);
                  }}
                  className="col-span-3 h-9 rounded-xl border bg-background px-3 text-xs"
                />
                {quoteType === "customer" && (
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
                    className="col-span-1 h-9 rounded-xl border bg-background px-2 text-center text-xs"
                  />
                )}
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
                  className="col-span-3 h-9 rounded-xl border bg-background px-3 text-right text-xs font-semibold tabular-nums"
                />
                <button
                  type="button"
                  aria-label="Xóa dòng"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="col-span-1 grid place-items-center rounded-xl text-hot hover:bg-hot/10"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={`grid gap-4 border-t pt-4 ${quoteType === "customer" ? "sm:grid-cols-2" : ""}`}>
          <label className="text-xs font-semibold">
            Ghi chú báo giá
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-xl border bg-background p-3 text-sm"
            />
          </label>
          {quoteType === "customer" && (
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
                  className="h-8 w-32 rounded-lg border bg-card px-2 text-right text-xs font-semibold tabular-nums"
                />
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-extrabold">
                <span>Tổng thanh toán</span>
                <span className="text-brand tabular-nums">{formatVND(total)}</span>
              </div>
            </div>
          )}
        </div>

        {msg && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{msg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
        >
          {saving && <Loader2 className="size-4 animate-spin" />}
          {quoteType === "catalog" ? "Tạo bảng giá quảng cáo" : "Tạo báo giá cho khách"}
        </button>
      </form>

      <div className="space-y-3">
        <h2 className="text-lg font-bold">Danh sách báo giá đã tạo ({quotations.length})</h2>
        {quotations.length === 0 ? (
          <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">Chưa có báo giá nào.</p>
        ) : (
          quotations.map((q) => {
            const isCatalog = getQuotationType(q) === "catalog";
            return (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-4 shadow-card">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-extrabold text-brand">{q.quote_code}</p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isCatalog ? "bg-amber-700/10 text-amber-700" : "bg-brand-soft text-brand"
                      }`}
                    >
                      {isCatalog ? "Bảng giá QC" : "Báo giá khách"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-semibold">
                    {isCatalog ? q.title : `${q.customer_name} — ${q.title}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(q.created_at).toLocaleString("vi-VN")} •{" "}
                    {isCatalog ? (
                      <strong className="text-foreground">{(q.items_json ?? []).length} sản phẩm</strong>
                    ) : (
                      <>
                        Tổng: <strong className="text-foreground tabular-nums">{formatVND(q.total_amount)}</strong>
                      </>
                    )}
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
                    <button
                      type="button"
                      onClick={() => void handleDelete(q.id)}
                      className="rounded-xl p-2 text-hot hover:bg-hot/10"
                      aria-label="Xóa báo giá"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
