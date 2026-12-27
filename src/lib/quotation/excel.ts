import "server-only";
import ExcelJS from "exceljs";
import { getQuotationType, type Quotation } from "@/types/quotation";
import type { CompanyConfig, VietQRConfig } from "@/lib/vietqr";

export async function generateQuotationExcel(
  q: Quotation,
  company: CompanyConfig,
  vietqr: VietQRConfig,
): Promise<Buffer> {
  const isCatalog = getQuotationType(q) === "catalog";
  const wb = new ExcelJS.Workbook();
  wb.creator = company.name;
  wb.created = new Date();

  const ws = wb.addWorksheet(isCatalog ? "Bang Gia" : "Bao Gia", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true },
  });

  ws.columns = isCatalog
    ? [
        { key: "stt", width: 8 },
        { key: "name", width: 42 },
        { key: "variant", width: 26 },
        { key: "unit", width: 20 },
      ]
    : [
        { key: "stt", width: 8 },
        { key: "name", width: 38 },
        { key: "variant", width: 22 },
        { key: "qty", width: 10 },
        { key: "unit", width: 18 },
        { key: "total", width: 20 },
      ];

  const lastCol = isCatalog ? "D" : "F";

  // Brand banner (merged)
  ws.mergeCells(`A1:${lastCol}1`);
  const titleCell = ws.getCell("A1");
  titleCell.value = company.name.toUpperCase();
  titleCell.font = { name: "Arial", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3D38B8" } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(1).height = 34;

  ws.mergeCells(`A2:${lastCol}2`);
  const subCell = ws.getCell("A2");
  subCell.value = `${isCatalog ? "BẢNG GIÁ DỊCH VỤ SỐ NIÊM YẾT" : "BẢNG BÁO GIÁ DỊCH VỤ SỐ"}  •  MÃ: ${q.quote_code}`;
  subCell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF3D38B8" } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F1FD" } };
  subCell.alignment = { vertical: "middle", horizontal: "center" };
  ws.getRow(2).height = 24;

  // Meta info
  ws.addRow([]);
  if (isCatalog) {
    ws.addRow(["Tiêu đề:", q.title || "Bảng giá tài khoản số", "Ngày lập:", new Date(q.created_at).toLocaleDateString("vi-VN")]);
    ws.addRow(["Hiệu lực:", q.valid_until ? new Date(q.valid_until).toLocaleDateString("vi-VN") : "Cập nhật liên tục", "Zalo hỗ trợ:", company.zalo]);
    for (const r of [4, 5]) {
      ws.getRow(r).font = { name: "Arial", size: 10 };
      ws.getCell(`A${r}`).font = { name: "Arial", size: 10, bold: true };
      ws.getCell(`C${r}`).font = { name: "Arial", size: 10, bold: true };
    }
  } else {
    ws.addRow(["Tiêu đề:", q.title || "Báo giá tài khoản số", "", "Ngày lập:", new Date(q.created_at).toLocaleDateString("vi-VN")]);
    ws.addRow(["Khách hàng:", q.customer_name, "", "Hiệu lực:", q.valid_until ? new Date(q.valid_until).toLocaleDateString("vi-VN") : "7 ngày"]);
    ws.addRow(["Liên hệ:", q.customer_contact || "—", "", "Zalo hỗ trợ:", company.zalo]);
    for (const r of [4, 5, 6]) {
      ws.getRow(r).font = { name: "Arial", size: 10 };
      ws.getCell(`A${r}`).font = { name: "Arial", size: 10, bold: true };
      ws.getCell(`D${r}`).font = { name: "Arial", size: 10, bold: true };
    }
  }

  ws.addRow([]);

  // Table header
  const headerRow = ws.addRow(
    isCatalog
      ? ["STT", "Sản phẩm", "Gói / Thời hạn", "Giá bán (VND)"]
      : ["STT", "Sản phẩm", "Gói / Thời hạn", "SL", "Đơn giá (VND)", "Thành tiền (VND)"],
  );
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3D38B8" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFD1D5DB" } },
      bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
      left: { style: "thin", color: { argb: "FFD1D5DB" } },
      right: { style: "thin", color: { argb: "FFD1D5DB" } },
    };
  });

  const items = q.items_json ?? [];
  let subtotal = 0;

  items.forEach((item, idx) => {
    const qty = Number(item.quantity);
    const unit = Number(item.unit_price);
    const lineTotal = qty * unit;
    subtotal += lineTotal;

    const row = ws.addRow(
      isCatalog
        ? [idx + 1, item.name, item.variant || "Tiêu chuẩn", unit]
        : [idx + 1, item.name, item.variant || "Tiêu chuẩn", qty, unit, lineTotal],
    );
    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Arial", size: 10 };
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF9FAFB" } };
      }
      cell.border = {
        top: { style: "thin", color: { argb: "FFE5E7EB" } },
        bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
        left: { style: "thin", color: { argb: "FFE5E7EB" } },
        right: { style: "thin", color: { argb: "FFE5E7EB" } },
      };
      if (colNumber === 1 || (!isCatalog && colNumber === 4)) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }
      if ((isCatalog && colNumber === 4) || (!isCatalog && (colNumber === 5 || colNumber === 6))) {
        cell.numFmt = '#,##0"đ"';
        cell.alignment = { vertical: "middle", horizontal: "right" };
        if (isCatalog && colNumber === 4) {
          cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF3D38B8" } };
        }
      }
    });
  });

  if (!isCatalog) {
    const discount = Number(q.discount_amount) || 0;
    const grandTotal = Math.max(0, subtotal - discount);

    const subRow = ws.addRow(["", "", "", "", "Tạm tính:", subtotal]);
    subRow.getCell(5).font = { name: "Arial", size: 10, bold: true };
    subRow.getCell(6).numFmt = '#,##0"đ"';
    subRow.getCell(6).font = { name: "Arial", size: 10, bold: true };

    if (discount > 0) {
      const disRow = ws.addRow(["", "", "", "", "Chiết khấu:", -discount]);
      disRow.getCell(5).font = { name: "Arial", size: 10, bold: true };
      disRow.getCell(6).numFmt = '#,##0"đ"';
      disRow.getCell(6).font = { name: "Arial", size: 10, bold: true, color: { argb: "FFDC2626" } };
    }

    const totalRow = ws.addRow(["", "", "", "", "TỔNG THANH TOÁN:", grandTotal]);
    totalRow.height = 26;
    totalRow.getCell(5).font = { name: "Arial", size: 11, bold: true, color: { argb: "FF3D38B8" } };
    totalRow.getCell(6).numFmt = '#,##0"đ"';
    totalRow.getCell(6).font = { name: "Arial", size: 12, bold: true, color: { argb: "FF3D38B8" } };
    totalRow.getCell(6).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F1FD" } };
  }

  ws.addRow([]);
  if (q.note) {
    ws.addRow(["Ghi chú:", q.note]);
  }
  ws.addRow(["Thông tin thanh toán:", `${vietqr.bank_id} — STK: ${vietqr.account_no} — Chủ TK: ${vietqr.account_name}`]);
  ws.addRow(["Nội dung chuyển khoản:", q.quote_code]);
  ws.addRow(["Hỗ trợ Zalo 24/7:", `${company.zalo} (${company.zalo_url})`]);

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
