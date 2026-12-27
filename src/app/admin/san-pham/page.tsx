"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Save, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { parseWarranty, serializeWarranty } from "@/lib/warranty";
import type { Category, Product, StockStatus } from "@/types/catalog";

interface BulkEditRow {
  sale_price: number;
  original_price: number;
  stock_status: StockStatus;
}

interface VariantForm {
  id?: string;
  name: string;
  original_price: number;
  sale_price: number;
  has_warranty: boolean;
  warranty_duration: string;
  warranty_policy: string;
  stock_status: StockStatus;
}

interface ProductForm {
  id?: string;
  category_id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  thumbnail_url: string;
  badge: string;
  is_featured: boolean;
  is_active: boolean;
  variants: VariantForm[];
}

const emptyForm = (catId = ""): ProductForm => ({
  category_id: catId,
  name: "",
  slug: "",
  short_description: "",
  description: "",
  thumbnail_url: "",
  badge: "",
  is_featured: false,
  is_active: true,
  variants: [
    {
      name: "1 Tháng",
      original_price: 200000,
      sale_price: 99000,
      has_warranty: true,
      warranty_duration: "Bảo hành 1 tháng",
      warranty_policy: "Bảo hành 1 đổi 1 trong suốt thời gian sử dụng nếu lỗi từ hệ thống.",
      stock_status: "in_stock",
    },
  ],
});

export default function AdminProductsPage() {
  const { profile } = useAuth();
  const canEdit = profile?.role === "super_admin" || profile?.role === "admin";

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Record<string, BulkEditRow>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  const [modal, setModal] = useState<ProductForm | null>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/products");
    const data = (await res.json()) as { categories?: Category[]; products?: Product[] };
    setCategories(data.categories ?? []);
    setProducts(data.products ?? []);
    setDirty({});
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  function markDirty(variantId: string, base: BulkEditRow, patch: Partial<BulkEditRow>) {
    setDirty((prev) => ({ ...prev, [variantId]: { ...(prev[variantId] ?? base), ...patch } }));
  }

  async function saveBulk() {
    const entries = Object.entries(dirty);
    if (entries.length === 0) return;
    setSavingBulk(true);
    setMessage(null);
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bulkVariants: entries.map(([id, row]) => ({ id, ...row })),
      }),
    });
    setSavingBulk(false);
    if (res.ok) {
      setMessage(`Đã cập nhật nhanh ${entries.length} gói sản phẩm.`);
      await load();
    } else {
      const d = (await res.json()) as { error?: string };
      setMessage(d.error ?? "Lỗi cập nhật giá.");
    }
  }

  async function handleUpload(file: File) {
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = (await res.json()) as { url?: string; error?: string };
    setUploading(false);
    if (data.url) {
      setModal((m) => (m ? { ...m, thumbnail_url: data.url! } : m));
    } else {
      setMessage(data.error ?? "Upload thất bại.");
    }
  }

  async function saveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setSavingModal(true);
    const isEdit = Boolean(modal.id);
    const payload = {
      ...modal,
      variants: modal.variants.map((v) => ({
        id: v.id,
        name: v.name,
        original_price: v.original_price,
        sale_price: v.sale_price,
        stock_status: v.stock_status,
        warranty_policy: serializeWarranty({
          hasWarranty: v.has_warranty,
          duration: v.warranty_duration,
          policy: v.warranty_policy,
        }),
      })),
    };
    const res = await fetch("/api/admin/products", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isEdit ? { product: payload } : payload),
    });
    setSavingModal(false);
    if (res.ok) {
      setModal(null);
      setMessage(isEdit ? "Đã cập nhật sản phẩm." : "Đã thêm sản phẩm mới.");
      await load();
    } else {
      const d = (await res.json()) as { error?: string };
      setMessage(d.error ?? "Không thể lưu sản phẩm.");
    }
  }

  async function deleteProduct(id: string, name: string) {
    if (!confirm(`Xóa sản phẩm "${name}"?`)) return;
    const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setMessage(`Đã xóa "${name}".`);
      await load();
    }
  }

  const dirtyCount = Object.keys(dirty).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quản lý Sản phẩm &amp; Giá nhanh</h1>
          <p className="text-sm text-muted-foreground">
            Chỉnh trực tiếp giá gốc, giá bán, trạng thái kho ngay trên bảng rồi bấm Lưu hàng loạt.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && dirtyCount > 0 && (
            <button
              onClick={saveBulk}
              disabled={savingBulk}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingBulk ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              Lưu {dirtyCount} thay đổi giá
            </button>
          )}
          {canEdit && (
            <button
              onClick={() => setModal(emptyForm(categories[0]?.id ?? ""))}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground shadow-card hover:opacity-90"
            >
              <Plus className="size-4" /> Thêm sản phẩm
            </button>
          )}
        </div>
      </div>

      {message && <p className="rounded-xl bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand">{message}</p>}

      {loading ? (
        <div className="skeleton h-64 rounded-2xl" />
      ) : (
        <div className="overflow-x-auto rounded-3xl border bg-card shadow-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                <th className="px-4 py-3">Sản phẩm</th>
                <th className="px-4 py-3">Gói biến thể</th>
                <th className="px-4 py-3">Bảo hành</th>
                <th className="px-4 py-3">Giá gốc (VND)</th>
                <th className="px-4 py-3">Giá bán (VND)</th>
                <th className="px-4 py-3">Trạng thái</th>
                {canEdit && <th className="px-4 py-3 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {products.map((p) =>
                p.variants.map((v, vIdx) => {
                  const base: BulkEditRow = {
                    sale_price: v.sale_price,
                    original_price: v.original_price,
                    stock_status: v.stock_status,
                  };
                  const current = dirty[v.id] ?? base;
                  const isDirty = Boolean(dirty[v.id]);
                  return (
                    <tr key={v.id} className={isDirty ? "bg-amber-50/70" : ""}>
                      {vIdx === 0 ? (
                        <td rowSpan={p.variants.length} className="border-r px-4 py-3 align-top">
                          <p className="font-bold">{p.name}</p>
                          <p className="text-xs text-muted-foreground">/{p.slug}</p>
                        </td>
                      ) : null}
                      <td className="px-4 py-2.5 font-medium">{v.name}</td>
                      <td className="px-4 py-2.5">
                        {(() => {
                          const w = parseWarranty(v.warranty_policy);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                w.hasWarranty ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {w.hasWarranty && <ShieldCheck className="size-3" />} {w.duration}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={current.original_price}
                          onChange={(e) => markDirty(v.id, base, { original_price: Number(e.target.value) })}
                          className="h-9 w-28 rounded-lg border bg-background px-2.5 text-right tabular-nums outline-none focus:border-brand disabled:opacity-60"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={current.sale_price}
                          onChange={(e) => markDirty(v.id, base, { sale_price: Number(e.target.value) })}
                          className="h-9 w-28 rounded-lg border bg-background px-2.5 text-right font-bold text-brand tabular-nums outline-none focus:border-brand disabled:opacity-60"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          disabled={!canEdit}
                          value={current.stock_status}
                          onChange={(e) => markDirty(v.id, base, { stock_status: e.target.value as StockStatus })}
                          className="h-9 rounded-lg border bg-background px-2 text-xs font-semibold outline-none focus:border-brand disabled:opacity-60"
                        >
                          <option value="in_stock">Còn hàng</option>
                          <option value="low_stock">Sắp hết</option>
                          <option value="out_of_stock">Hết hàng</option>
                        </select>
                      </td>
                      {canEdit && vIdx === 0 ? (
                        <td rowSpan={p.variants.length} className="border-l px-4 py-3 text-right align-top">
                          <div className="inline-flex gap-1">
                            <button
                              onClick={() =>
                                setModal({
                                  id: p.id,
                                  category_id: p.category_id ?? "",
                                  name: p.name,
                                  slug: p.slug,
                                  short_description: p.short_description,
                                  description: p.description,
                                  thumbnail_url: p.thumbnail_url ?? "",
                                  badge: p.badge ?? "",
                                  is_featured: p.is_featured,
                                  is_active: p.is_active,
                                  variants: p.variants.map((x) => {
                                    const w = parseWarranty(x.warranty_policy);
                                    return {
                                      id: x.id,
                                      name: x.name,
                                      original_price: x.original_price,
                                      sale_price: x.sale_price,
                                      has_warranty: w.hasWarranty,
                                      warranty_duration: w.hasWarranty ? w.duration : "",
                                      warranty_policy: w.policy,
                                      stock_status: x.stock_status,
                                    };
                                  }),
                                })
                              }
                              className="rounded-lg p-2 hover:bg-muted"
                              title="Sửa chi tiết"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              onClick={() => deleteProduct(p.id, p.name)}
                              className="rounded-lg p-2 text-hot hover:bg-hot/10"
                              title="Xóa"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={saveModal}
            className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl border bg-card p-6 shadow-pop"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-bold">{modal.id ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm mới"}</h2>
              <button type="button" onClick={() => setModal(null)} className="rounded-full p-1.5 hover:bg-muted">
                <X className="size-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold">
                Tên sản phẩm *
                <input
                  required
                  value={modal.name}
                  onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border px-3 text-sm"
                />
              </label>
              <label className="text-xs font-semibold">
                Slug (URL) *
                <input
                  required
                  value={modal.slug}
                  onChange={(e) => setModal({ ...modal, slug: e.target.value })}
                  placeholder="chatgpt-plus"
                  className="mt-1 h-10 w-full rounded-xl border px-3 text-sm"
                />
              </label>
              <label className="text-xs font-semibold">
                Danh mục
                <select
                  value={modal.category_id}
                  onChange={(e) => setModal({ ...modal, category_id: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
                >
                  <option value="">-- Chọn danh mục --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Badge (Hot, Bán chạy, Giảm giá...)
                <input
                  value={modal.badge}
                  onChange={(e) => setModal({ ...modal, badge: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border px-3 text-sm"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold">Ảnh đại diện (URL hoặc upload lên Supabase Storage)</span>
              <div className="flex gap-2">
                <input
                  value={modal.thumbnail_url}
                  onChange={(e) => setModal({ ...modal, thumbnail_url: e.target.value })}
                  placeholder="https://..."
                  className="h-10 flex-1 rounded-xl border px-3 text-sm"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold hover:bg-muted">
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <label className="block text-xs font-semibold">
              Mô tả ngắn
              <input
                value={modal.short_description}
                onChange={(e) => setModal({ ...modal, short_description: e.target.value })}
                className="mt-1 h-10 w-full rounded-xl border px-3 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold">
              Mô tả chi tiết (Markdown)
              <textarea
                rows={4}
                value={modal.description}
                onChange={(e) => setModal({ ...modal, description: e.target.value })}
                className="mt-1 w-full rounded-xl border p-3 text-sm"
              />
            </label>

            <div className="flex gap-5 text-sm">
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={modal.is_featured}
                  onChange={(e) => setModal({ ...modal, is_featured: e.target.checked })}
                />
                Sản phẩm nổi bật (Bán chạy)
              </label>
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={modal.is_active}
                  onChange={(e) => setModal({ ...modal, is_active: e.target.checked })}
                />
                Đang bán
              </label>
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Các gói biến thể</span>
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      ...modal,
                      variants: [
                        ...modal.variants,
                        {
                          name: "3 Tháng",
                          original_price: 500000,
                          sale_price: 250000,
                          has_warranty: true,
                          warranty_duration: "Bảo hành 3 tháng",
                          warranty_policy: "Bảo hành 1 đổi 1 trong suốt 3 tháng sử dụng nếu lỗi từ hệ thống.",
                          stock_status: "in_stock",
                        },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  + Thêm gói
                </button>
              </div>
              {modal.variants.map((v, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border bg-muted/30 p-3">
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      required
                      placeholder="Tên gói"
                      value={v.name}
                      onChange={(e) => {
                        const next = [...modal.variants];
                        next[idx] = { ...v, name: e.target.value };
                        setModal({ ...modal, variants: next });
                      }}
                      className="col-span-4 h-9 rounded-lg border bg-card px-2 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Giá gốc"
                      value={v.original_price}
                      onChange={(e) => {
                        const next = [...modal.variants];
                        next[idx] = { ...v, original_price: Number(e.target.value) };
                        setModal({ ...modal, variants: next });
                      }}
                      className="col-span-3 h-9 rounded-lg border bg-card px-2 text-right text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Giá bán"
                      value={v.sale_price}
                      onChange={(e) => {
                        const next = [...modal.variants];
                        next[idx] = { ...v, sale_price: Number(e.target.value) };
                        setModal({ ...modal, variants: next });
                      }}
                      className="col-span-3 h-9 rounded-lg border bg-card px-2 text-right text-xs font-bold text-brand"
                    />
                    <button
                      type="button"
                      onClick={() => setModal({ ...modal, variants: modal.variants.filter((_, i) => i !== idx) })}
                      className="col-span-2 grid place-items-center rounded-lg text-hot hover:bg-hot/10"
                      aria-label="Xóa gói"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>

                  <div className="grid gap-2 border-t border-border/60 pt-2 sm:grid-cols-12">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold sm:col-span-4">
                      <input
                        type="checkbox"
                        checked={v.has_warranty}
                        onChange={(e) => {
                          const next = [...modal.variants];
                          next[idx] = { ...v, has_warranty: e.target.checked };
                          setModal({ ...modal, variants: next });
                        }}
                        className="size-4 rounded accent-brand"
                      />
                      Có bảo hành
                    </label>
                    {v.has_warranty && (
                      <input
                        placeholder="Thời hạn BH (VD: Bảo hành 1 tháng, 30 ngày...)"
                        value={v.warranty_duration}
                        onChange={(e) => {
                          const next = [...modal.variants];
                          next[idx] = { ...v, warranty_duration: e.target.value };
                          setModal({ ...modal, variants: next });
                        }}
                        className="h-8 rounded-lg border bg-card px-2.5 text-xs sm:col-span-8"
                      />
                    )}
                    <textarea
                      rows={2}
                      placeholder={
                        v.has_warranty
                          ? "Ghi rõ chính sách bảo hành (VD: 1 đổi 1 trong 30 ngày nếu lỗi đăng nhập, không áp dụng khi tự đổi mật khẩu...)"
                          : "Ghi chú thêm cho gói không bảo hành (tùy chọn, VD: Bao đăng nhập lần đầu)"
                      }
                      value={v.warranty_policy}
                      onChange={(e) => {
                        const next = [...modal.variants];
                        next[idx] = { ...v, warranty_policy: e.target.value };
                        setModal({ ...modal, variants: next });
                      }}
                      className="w-full rounded-lg border bg-card p-2 text-xs sm:col-span-12"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 border-t pt-4">
              <button type="button" onClick={() => setModal(null)} className="rounded-xl border px-4 py-2 text-sm font-semibold">
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingModal}
                className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground"
              >
                {savingModal && <Loader2 className="size-4 animate-spin" />} Lưu sản phẩm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
