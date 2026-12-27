import "server-only";
import { formatVND } from "@/lib/format";

export interface OrderNotifyPayload {
  id: string;
  ticket_code: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  total_amount: number;
  status: string;
  partner_name?: string | null;
  commission_amount?: number;
  items: { product_name_snapshot: string; variant_name_snapshot: string; quantity: number; unit_price: number }[];
}

export interface PayoutNotifyPayload {
  id: string;
  request_code: string;
  partner_name: string;
  partner_slug: string;
  amount: number;
  bank_name: string;
  account_no: string;
  account_name: string;
  note: string | null;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getTelegramEnv() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const adminIds = (process.env.TELEGRAM_ADMIN_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return { token, adminIds };
}

/** Sends an order alert with inline action buttons to all whitelisted TELEGRAM_ADMIN_IDS. */
export async function notifyOrderPaidTelegram(order: OrderNotifyPayload): Promise<void> {
  const { token, adminIds } = getTelegramEnv();
  if (!token || adminIds.length === 0) return;

  const lines = order.items
    .map(
      (i, idx) =>
        `${idx + 1}. <b>${escapeHtml(i.product_name_snapshot)}</b> — ${escapeHtml(i.variant_name_snapshot)} × ${i.quantity} (${formatVND(i.unit_price * i.quantity)})`,
    )
    .join("\n");

  const partnerLine = order.partner_name
    ? `🤝 <b>Nguồn Đối tác:</b> ${escapeHtml(order.partner_name)} (Hoa hồng: <b>${formatVND(order.commission_amount ?? 0)}</b>)`
    : null;

  const text = [
    `🔔 <b>ĐƠN HÀNG MỚI ĐÃ CHUYỂN KHOẢN</b>`,
    `🎫 Mã Ticket: <code>${escapeHtml(order.ticket_code)}</code>`,
    partnerLine,
    `👤 Khách hàng: ${escapeHtml(order.customer_name)}`,
    `📧 Email: ${escapeHtml(order.customer_email)}`,
    order.customer_phone ? `📱 SĐT/Zalo: ${escapeHtml(order.customer_phone)}` : null,
    ``,
    `🛒 <b>Chi tiết sản phẩm:</b>`,
    lines,
    ``,
    `💰 <b>Tổng thu: ${formatVND(order.total_amount)}</b>`,
    `⏱ SLA: Cần xử lý trong vòng 24 giờ.`,
  ]
    .filter((x) => x !== null)
    .join("\n");

  const reply_markup = {
    inline_keyboard: [
      [
        { text: "✅ Xác nhận Đã Xử Lý", callback_data: `order:complete:${order.id}` },
        { text: "❌ Hủy / Hoàn Tiền", callback_data: `order:refund:${order.id}` },
      ],
    ],
  };

  await Promise.allSettled(
    adminIds.map((chatId) =>
      fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", reply_markup }),
      }),
    ),
  );
}

/** Sends a partner withdrawal (payout) request alert with Approve / Reject inline buttons. */
export async function notifyPayoutRequestTelegram(p: PayoutNotifyPayload): Promise<void> {
  const { token, adminIds } = getTelegramEnv();
  if (!token || adminIds.length === 0) return;

  const text = [
    `💸 <b>YÊU CẦU RÚT HOA HỒNG ĐỐI TÁC</b>`,
    `🧾 Mã lệnh: <code>${escapeHtml(p.request_code)}</code>`,
    `🤝 Đối tác: <b>${escapeHtml(p.partner_name)}</b> (<code>${escapeHtml(p.partner_slug)}</code>)`,
    `💰 Số tiền rút: <b>${formatVND(p.amount)}</b>`,
    ``,
    `🏦 <b>Thông tin nhận tiền:</b>`,
    `• Ngân hàng: <b>${escapeHtml(p.bank_name)}</b>`,
    `• Số TK: <code>${escapeHtml(p.account_no)}</code>`,
    `• Chủ TK: <b>${escapeHtml(p.account_name)}</b>`,
    p.note ? `📝 Ghi chú: ${escapeHtml(p.note)}` : null,
  ]
    .filter((x) => x !== null)
    .join("\n");

  const reply_markup = {
    inline_keyboard: [
      [
        { text: "✅ Đã chuyển tiền (Duyệt)", callback_data: `payout:approve:${p.id}` },
        { text: "❌ Từ chối (Hoàn số dư)", callback_data: `payout:reject:${p.id}` },
      ],
    ],
  };

  await Promise.allSettled(
    adminIds.map((chatId) =>
      fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", reply_markup }),
      }),
    ),
  );
}
