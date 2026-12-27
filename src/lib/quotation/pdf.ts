import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { getQuotationType, type Quotation } from "@/types/quotation";
import type { CompanyConfig, VietQRConfig } from "@/lib/vietqr";
import { formatVND } from "@/lib/format";

let regularBytes: Uint8Array | null = null;
let boldBytes: Uint8Array | null = null;

function loadFonts() {
  if (!regularBytes) {
    regularBytes = fs.readFileSync(path.join(process.cwd(), "public/fonts/BeVietnamPro-Regular.ttf"));
  }
  if (!boldBytes) {
    boldBytes = fs.readFileSync(path.join(process.cwd(), "public/fonts/BeVietnamPro-Bold.ttf"));
  }
  return { regularBytes, boldBytes };
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxChars) {
      current = (current + " " + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export async function generateQuotationPdf(
  q: Quotation,
  company: CompanyConfig,
  vietqr: VietQRConfig,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const { regularBytes: reg, boldBytes: bld } = loadFonts();
  const fontRegular = await doc.embedFont(reg);
  const fontBold = await doc.embedFont(bld);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  const brand = rgb(0.24, 0.22, 0.72);
  const dark = rgb(0.12, 0.13, 0.18);
  const muted = rgb(0.45, 0.47, 0.55);
  const border = rgb(0.86, 0.88, 0.92);
  const softBg = rgb(0.95, 0.96, 0.99);

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 40;

  const isCatalog = getQuotationType(q) === "catalog";

  // Header band
  page.drawRectangle({ x: 0, y: pageHeight - 108, width: pageWidth, height: 108, color: brand });
  page.drawText(company.name.toUpperCase(), {
    x: margin,
    y: pageHeight - 46,
    size: 16,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(isCatalog ? "BẢNG GIÁ DỊCH VỤ SỐ NIÊM YẾT" : "BẢNG BÁO GIÁ / HÓA ĐƠN DỊCH VỤ SỐ", {
    x: margin,
    y: pageHeight - 68,
    size: 11,
    font: fontRegular,
    color: rgb(0.88, 0.9, 1),
  });
  page.drawText(`Zalo hỗ trợ: ${company.zalo}  •  ${company.website || "taikhoansogiasi.vercel.app"}`, {
    x: margin,
    y: pageHeight - 88,
    size: 9,
    font: fontRegular,
    color: rgb(0.82, 0.85, 1),
  });

  // Quote code box on right
  const codeText = `Mã: ${q.quote_code}`;
  const codeW = fontBold.widthOfTextAtSize(codeText, 11);
  page.drawText(codeText, {
    x: pageWidth - margin - codeW,
    y: pageHeight - 48,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  const dateText = `Ngày lập: ${new Date(q.created_at).toLocaleDateString("vi-VN")}`;
  const dateW = fontRegular.widthOfTextAtSize(dateText, 9);
  page.drawText(dateText, {
    x: pageWidth - margin - dateW,
    y: pageHeight - 66,
    size: 9,
    font: fontRegular,
    color: rgb(0.9, 0.92, 1),
  });
  if (q.valid_until) {
    const valText = `Hiệu lực đến: ${new Date(q.valid_until).toLocaleDateString("vi-VN")}`;
    const valW = fontRegular.widthOfTextAtSize(valText, 9);
    page.drawText(valText, {
      x: pageWidth - margin - valW,
      y: pageHeight - 82,
      size: 9,
      font: fontRegular,
      color: rgb(0.9, 0.92, 1),
    });
  }

  y = pageHeight - 134;

  // Customer info box
  page.drawRectangle({ x: margin, y: y - 54, width: contentWidth, height: 60, color: softBg, borderColor: border, borderWidth: 1 });
  page.drawText(q.title || "Báo giá tài khoản số & phần mềm bản quyền", {
    x: margin + 12,
    y: y - 14,
    size: 11,
    font: fontBold,
    color: dark,
  });
  page.drawText(`Khách hàng: ${q.customer_name}`, {
    x: margin + 12,
    y: y - 32,
    size: 9.5,
    font: fontRegular,
    color: dark,
  });
  if (q.customer_contact) {
    page.drawText(`Liên hệ: ${q.customer_contact}`, {
      x: margin + 12,
      y: y - 47,
      size: 9.5,
      font: fontRegular,
      color: muted,
    });
  }

  y -= 76;

  // Table header
  const colX = isCatalog
    ? [margin, margin + 36, margin + 400]
    : [margin, margin + 32, margin + 275, margin + 330, margin + 415];
  const drawTableHeader = () => {
    page.drawRectangle({ x: margin, y: y - 22, width: contentWidth, height: 24, color: brand });
    const headers = isCatalog
      ? ["STT", "Sản phẩm / Gói dịch vụ", "Giá bán"]
      : ["STT", "Sản phẩm / Gói dịch vụ", "SL", "Đơn giá", "Thành tiền"];
    headers.forEach((h, idx) => {
      page.drawText(h, { x: colX[idx] + 6, y: y - 14, size: 9, font: fontBold, color: rgb(1, 1, 1) });
    });
    y -= 24;
  };
  drawTableHeader();

  const items = q.items_json ?? [];
  let subtotal = 0;

  items.forEach((item, index) => {
    const lineTotal = Number(item.unit_price) * Number(item.quantity);
    subtotal += lineTotal;
    const label = item.variant ? `${item.name} (${item.variant})` : item.name;
    const wrapped = wrapText(label, isCatalog ? 56 : 38);
    const rowH = Math.max(24, wrapped.length * 13 + 10);

    if (y - rowH < 150) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 48;
      drawTableHeader();
    }

    if (index % 2 === 1) {
      page.drawRectangle({ x: margin, y: y - rowH, width: contentWidth, height: rowH, color: softBg });
    }
    page.drawLine({
      start: { x: margin, y: y - rowH },
      end: { x: margin + contentWidth, y: y - rowH },
      thickness: 0.5,
      color: border,
    });

    page.drawText(String(index + 1), { x: colX[0] + 8, y: y - 15, size: 9, font: fontRegular, color: muted });
    wrapped.forEach((line, lIdx) => {
      page.drawText(line, { x: colX[1] + 6, y: y - 15 - lIdx * 13, size: 9, font: fontRegular, color: dark });
    });
    if (isCatalog) {
      page.drawText(formatVND(Number(item.unit_price)), { x: colX[2] + 6, y: y - 15, size: 9.5, font: fontBold, color: brand });
    } else {
      page.drawText(String(item.quantity), { x: colX[2] + 8, y: y - 15, size: 9, font: fontRegular, color: dark });
      page.drawText(formatVND(Number(item.unit_price)), { x: colX[3] + 6, y: y - 15, size: 9, font: fontRegular, color: dark });
      page.drawText(formatVND(lineTotal), { x: colX[4] + 6, y: y - 15, size: 9, font: fontBold, color: dark });
    }

    y -= rowH;
  });

  // Totals block (only for customer quotations, omitted for catalog/advertising price lists)
  y -= 14;
  if (!isCatalog) {
    const discount = Number(q.discount_amount) || 0;
    const grandTotal = Math.max(0, subtotal - discount);

    const drawSummaryRow = (label: string, val: string, bold = false, highlight = false) => {
      const f = bold ? fontBold : fontRegular;
      const sz = bold ? 11 : 9.5;
      const col = highlight ? brand : dark;
      page.drawText(label, { x: margin + 290, y, size: sz, font: f, color: muted });
      const w = f.widthOfTextAtSize(val, sz);
      page.drawText(val, { x: pageWidth - margin - w, y, size: sz, font: f, color: col });
      y -= bold ? 22 : 16;
    };

    drawSummaryRow("Tạm tính:", formatVND(subtotal));
    if (discount > 0) drawSummaryRow("Chiết khấu:", `- ${formatVND(discount)}`);
    drawSummaryRow("TỔNG THANH TOÁN:", formatVND(grandTotal), true, true);
  }

  if (q.note) {
    y -= 6;
    page.drawText("Ghi chú:", { x: margin, y, size: 9.5, font: fontBold, color: dark });
    y -= 14;
    for (const line of wrapText(q.note, 85)) {
      page.drawText(line, { x: margin, y, size: 9, font: fontRegular, color: muted });
      y -= 13;
    }
  }

  // Payment & Footer box
  y -= 14;
  if (y < 120) {
    page = doc.addPage([pageWidth, pageHeight]);
    y = pageHeight - 60;
  }
  page.drawRectangle({ x: margin, y: y - 74, width: contentWidth, height: 80, color: softBg, borderColor: border, borderWidth: 1 });
  page.drawText("THÔNG TIN THANH TOÁN & HỖ TRỢ", { x: margin + 12, y: y - 14, size: 9.5, font: fontBold, color: brand });
  page.drawText(`Ngân hàng: ${vietqr.bank_id}  •  STK: ${vietqr.account_no}  •  Chủ TK: ${vietqr.account_name}`, {
    x: margin + 12,
    y: y - 32,
    size: 9,
    font: fontRegular,
    color: dark,
  });
  page.drawText(`Nội dung chuyển khoản: ${q.quote_code}`, {
    x: margin + 12,
    y: y - 47,
    size: 9,
    font: fontBold,
    color: dark,
  });
  page.drawText(`Hotline / Zalo hỗ trợ 24/7: ${company.zalo} (${company.zalo_url})`, {
    x: margin + 12,
    y: y - 62,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  // Signature / thank you
  const footerY = Math.max(42, y - 110);
  page.drawText(`Cảm ơn Quý khách đã tin tưởng sử dụng dịch vụ của ${company.name.toUpperCase()}!`, {
    x: margin,
    y: footerY,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  return doc.save();
}
