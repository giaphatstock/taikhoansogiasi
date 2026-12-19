import { NextResponse } from "next/server";
import { webhookCallback } from "grammy";
import { createTelegramBot } from "@/lib/telegram/bot";

export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const providedSecret = req.headers.get("x-telegram-bot-api-secret-token");

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return NextResponse.json({ error: "TELEGRAM_BOT_TOKEN not configured" }, { status: 503 });
  }

  const bot = createTelegramBot();
  const handler = webhookCallback(bot, "std/http");
  return handler(req);
}
