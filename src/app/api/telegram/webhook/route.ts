import { NextResponse } from "next/server";
import { webhookCallback } from "grammy";
import { createTelegramBot } from "@/lib/telegram/bot";

export const maxDuration = 30;

// Cache the bot + webhook handler across warm serverless invocations so grammY
// doesn't call Telegram's `getMe` on every single button click.
let cachedToken: string | undefined;
let cachedHandler: ((req: Request) => Promise<Response>) | null = null;

function getWebhookHandler(token: string) {
  if (!cachedHandler || cachedToken !== token) {
    const bot = createTelegramBot();
    cachedHandler = webhookCallback(bot, "std/http");
    cachedToken = token;
  }
  return cachedHandler;
}

export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const providedSecret = req.headers.get("x-telegram-bot-api-secret-token");

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "TELEGRAM_BOT_TOKEN not configured" }, { status: 503 });
  }

  try {
    const handler = getWebhookHandler(token);
    return await handler(req);
  } catch (err) {
    console.error("[telegram-webhook] Error:", err);
    // Return 200 to prevent Telegram from infinitely retrying broken updates
    return NextResponse.json({ ok: true });
  }
}
