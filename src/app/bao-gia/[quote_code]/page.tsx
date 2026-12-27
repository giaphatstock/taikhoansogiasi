import type { Metadata } from "next";
import { FileSpreadsheet, FileText, MessageCircle } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { formatVND } from "@/lib/format";
import { getQuotationType, type Quotation } from "@/types/quotation";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ quote_code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Báo giá ${(await params).quote_code}` };
}

export default async function PublicQuotationPage({ params }: Props) {
  const code = decodeURIComponent((await params).quote_code).trim().toUpperCase();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Thiếu cấu hình SUPABASE_SERVICE_ROLE_KEY.</div>;
  }

  const admin = createAdminClient();
  const { data } = await admin.from("quotations").select("*").eq("quote_code", code).maybeSingle();
  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold">Không tìm thấy báo giá</h1>
        <p className="mt-2 text-sm text-muted-foreground">Mã báo giá “{code}” không tồn tại hoặc đã bị xóa.</p>
      </div>
    );
  }

  const { data: settings } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
  const map = Object.fromEntries((settings ?? []).map((r) => [r.key, r.value]));
  const vietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };
  const company: CompanyConfig = { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) };

  const q = data as unknown as Quotation;
  const isCatalog = getQuotationType(q) === "catalog";
  const items = q.items_json ?? [];
  const subtotal = items.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0);
  const discount = Number(q.discount_amount) || 0;
  const grandTotal = Math.max(0, subtotal - discount);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 lg:px-6">
      <div className="flex flex-wrap items-center justify-end gap-2.5 print:hidden">
        <a
          href={`/api/quotations/${encodeURIComponent(q.quote_code)}/pdf`}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground shadow-card transition-opacity duration-150 hover:opacity-90"
        >
          <FileText className="size-4" /> Tải PDF
        </a>
        <a
          href={`/api/quotations/${encodeURIComponent(q.quote_code)}/excel`}
          className="inline-flex items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm font-semibold hover:bg-muted"
        >
          <FileSpreadsheet className="size-4 text-emerald-600" /> Tải Excel (.xlsx)
        </a>
      </div>

      <article className="overflow-hidden rounded-3xl border bg-card shadow-card">
        <header className="bg-[oklch(0.19_0.028_268)] px-6 py-8 text-white sm:px-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-lg font-extrabold tracking-tight sm:text-2xl">{company.name}</p>
              <p className="mt-1 text-sm text-white/85">
                {isCatalog ? "BẢNG GIÁ DỊCH VỤ SỐ NIÊM YẾT" : "BẢNG BÁO GIÁ / HÓA ĐƠN DỊCH VỤ SỐ"}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-mono text-base font-bold">{q.quote_code}</p>
              <p className="text-xs text-white/80">Ngày lập: {new Date(q.created_at).toLocaleDateString("vi-VN")}</p>
              {q.valid_until && (
                <p className="text-xs text-white/80">Hiệu lực đến: {new Date(q.valid_until).toLocaleDateString("vi-VN")}</p>
              )}
            </div>
          </div>
        </header>

        <div className="space-y-6 p-6 sm:p-10">
          <div className="rounded-2xl bg-muted/50 p-5">
            <h1 className="text-lg font-bold">
              {q.title || (isCatalog ? "Bảng giá tài khoản số & phần mềm bản quyền" : "Báo giá tài khoản số & phần mềm bản quyền")}
            </h1>
            {(!isCatalog || (q.customer_name && q.customer_name !== "Bảng giá công khai")) && (
              <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  <span className="text-muted-foreground">{isCatalog ? "Áp dụng:" : "Khách hàng:"}</span>{" "}
                  <strong>{q.customer_name}</strong>
                </p>
                {q.customer_contact && (
                  <p>
                    <span className="text-muted-foreground">Liên hệ:</span> <strong>{q.customer_contact}</strong>
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-brand-soft text-xs font-bold uppercase text-brand">
                  <th className="px-3 py-3 text-center">STT</th>
                  <th className="px-3 py-3">Sản phẩm / Gói dịch vụ</th>
                  {!isCatalog && <th className="px-3 py-3 text-center">SL</th>}
                  <th className="px-3 py-3 text-right">{isCatalog ? "Giá bán" : "Đơn giá"}</th>
                  {!isCatalog && <th className="px-3 py-3 text-right">Thành tiền</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-3 text-center text-muted-foreground">{idx + 1}</td>
                    <td className="px-3 py-3">
                      <p className="font-semibold">{item.name}</p>
                      {item.variant && <p className="text-xs text-muted-foreground">{item.variant}</p>}
                    </td>
                    {!isCatalog && <td className="px-3 py-3 text-center tabular-nums">{item.quantity}</td>}
                    <td className={`px-3 py-3 text-right tabular-nums ${isCatalog ? "font-bold text-brand" : ""}`}>
                      {formatVND(Number(item.unit_price))}
                    </td>
                    {!isCatalog && (
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">
                        {formatVND(Number(item.unit_price) * Number(item.quantity))}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!isCatalog && (
            <div className="ml-auto max-w-xs space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tạm tính</span>
                <span className="font-semibold tabular-nums">{formatVND(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-hot">
                  <span>Chiết khấu</span>
                  <span className="font-semibold tabular-nums">- {formatVND(discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 text-lg font-extrabold">
                <span>Tổng thanh toán</span>
                <span className="text-brand tabular-nums">{formatVND(grandTotal)}</span>
              </div>
            </div>
          )}

          {q.note && (
            <div className="rounded-xl border bg-muted/30 p-4 text-sm">
              <p className="font-semibold">Ghi chú</p>
              <p className="mt-1 whitespace-pre-line text-muted-foreground">{q.note}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-brand-soft/50 p-5 text-sm">
            <div className="space-y-1">
              <p className="font-bold text-brand">Thông tin thanh toán</p>
              <p>
                Ngân hàng <strong>{vietqr.bank_id}</strong> • STK: <strong className="font-mono">{vietqr.account_no}</strong>
              </p>
              <p>
                Chủ tài khoản: <strong>{vietqr.account_name}</strong> • Nội dung: <strong className="font-mono">{q.quote_code}</strong>
              </p>
            </div>
            <a
              href={company.zalo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0068FF] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <MessageCircle className="size-4" /> Zalo {company.zalo}
            </a>
          </div>
        </div>
      </article>
    </div>
  );
}
