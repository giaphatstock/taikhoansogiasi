import { NextResponse } from "next/server";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";

const BOT_COMMANDS = [
  { command: "menu", description: "Mở menu quản trị chính" },
  { command: "donhang", description: "Xem & duyệt đơn hàng theo trạng thái" },
  { command: "sp", description: "Quản lý sản phẩm (giá, ảnh, còn/hết hàng)" },
  { command: "tim", description: "Tìm sản phẩm theo từ khóa" },
  { command: "users", description: "Danh sách & phân quyền người dùng" },
  { command: "setgia", description: "Đổi giá nhanh: /setgia <mã_gói> <giá>" },
  { command: "baogia", description: "Tạo báo giá nhanh PDF/Excel" },
];

export async function POST(req: Request) {
  const auth = await requireRole(["super_admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) {
    return NextResponse.json(
      { error: "Thiếu TELEGRAM_BOT_TOKEN hoặc TELEGRAM_WEBHOOK_SECRET trên Vercel." },
      { status: 503 },
    );
  }

  const origin = new URL(req.url).origin.replace(/\/$/, "");
  const webhookUrl = `${origin}/api/telegram/webhook`;

  const [whRes, cmdRes] = await Promise.all([
    fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: true,
      }),
    }),
    fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commands: BOT_COMMANDS }),
    }),
  ]);

  const whJson = (await whRes.json()) as { ok?: boolean; description?: string };
  const cmdJson = (await cmdRes.json()) as { ok?: boolean; description?: string };

  if (!whRes.ok || !whJson.ok) {
    return NextResponse.json(
      { error: `Telegram setWebhook lỗi: ${whJson.description ?? whRes.statusText}` },
      { status: 502 },
    );
  }

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "telegram.sync_webhook",
    details: { webhookUrl, commandsSynced: Boolean(cmdJson.ok) },
  });

  return NextResponse.json({ ok: true, webhookUrl, commandsSynced: Boolean(cmdJson.ok) });
}
