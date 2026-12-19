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
  items: { product_name_snapshot: string; variant_name_snapshot: string; quantity: number; unit_price: number }[];
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Sends an order alert with inline action buttons to all whitelisted TELEGRAM_ADMIN_IDS. */
export async function notifyOrderPaidTelegram(order: OrderNotifyPayload): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const rawIds = process.env.TELEGRAM_ADMIN_IDS ?? "";
  const adminIds = rawIds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!token || adminIds.length === 0) return;

  const lines = order.items
    .map(
      (i, idx) =>
        `${idx + 1}. <b>${escapeHtml(i.product_name_snapshot)}</b> — ${escapeHtml(i.variant_name_snapshot)} × ${i.quantity} (${formatVND(i.unit_price * i.quantity)})`,
    )
    .join("\n");

  const text = [
    `🔔 <b>ĐƠN HÀNG MỚI ĐÃ CHUYỂN KHOẢN</b>`,
    `🎫 Mã Ticket: <code>${escapeHtml(order.ticket_code)}</code>`,
    `👤 Khách hàng: ${escapeHtml(order.customer_name)}`,
    `📧 Email: ${escapeHtml(order.customer_email)}`,
    order.customer_phone ? `📱 SĐT/Zalo: ${escapeHtml(order.customer_phone)}` : null,
    ``,
    `🛒 <b>Chi tiết sản phẩm:</b>`,
    lines,
    ``,
    `💰 <b>Tổng tiền: ${formatVND(order.total_amount)}</b>`,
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
