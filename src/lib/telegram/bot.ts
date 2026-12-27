import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { Bot, InlineKeyboard, InputFile } from "grammy";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { formatVND, removeDiacritics } from "@/lib/format";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, generateCode, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import { generateQuotationPdf } from "@/lib/quotation/pdf";
import { generateQuotationExcel } from "@/lib/quotation/excel";
import type { Quotation, QuotationItem } from "@/types/quotation";

function getAdminIds(): Set<string> {
  return new Set(
    (process.env.TELEGRAM_ADMIN_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

async function loadSettings() {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]);
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    vietqr: { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) },
    company: { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) },
  };
}

function mainMenuKeyboard() {
  return new InlineKeyboard()
    .text("📋 Đơn cần xử lý", "menu:orders")
    .text("💰 Sửa giá nhanh", "menu:prices")
    .row()
    .text("📄 Tạo báo giá nhanh", "menu:quote");
}

export function createTelegramBot(): Bot {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");

  const bot = new Bot(token);
  const whitelist = getAdminIds();

  // Strict whitelist middleware
  bot.use(async (ctx, next) => {
    const uid = ctx.from?.id ? String(ctx.from.id) : "";
    if (!uid || !whitelist.has(uid)) {
      if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text: "Không có quyền truy cập.", show_alert: true });
      return;
    }
    await next();
  });

  bot.command(["start", "menu"], async (ctx) => {
    await ctx.reply(
      [
        "⚡ <b>HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ — ADMIN BOT</b>",
        "",
        "Các lệnh hỗ trợ:",
        "• /donhang — Xem đơn chờ xử lý",
        "• /tim &lt;từ khóa&gt; — Tìm sản phẩm để sửa giá / tồn kho",
        "• /setgia &lt;mã_gói&gt; &lt;giá_mới&gt; — Cập nhật giá nhanh",
        "• /baogia Tên Khách | ChatGPT 1T x2, Netflix 1T x1",
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: mainMenuKeyboard() },
    );
  });

  // List paid_processing orders
  async function sendPendingOrders(chatId: number) {
    const admin = createAdminClient();
    const { data: orders } = await admin
      .from("orders")
      .select("id, ticket_code, customer_name, customer_email, total_amount, status, created_at")
      .in("status", ["paid_processing", "pending_payment"])
      .order("created_at", { ascending: false })
      .limit(8);

    if (!orders || orders.length === 0) {
      await bot.api.sendMessage(chatId, "✅ Hiện không có đơn hàng nào đang chờ xử lý.");
      return;
    }

    for (const o of orders) {
      const kb = new InlineKeyboard()
        .text("✅ Xác nhận Đã Xử Lý", `order:complete:${o.id}`)
        .text("❌ Hủy/Hoàn Tiền", `order:refund:${o.id}`);
      await bot.api.sendMessage(
        chatId,
        `🎫 <b>${o.ticket_code}</b> (${o.status})\n👤 ${o.customer_name} — ${o.customer_email}\n💰 <b>${formatVND(Number(o.total_amount))}</b>`,
        { parse_mode: "HTML", reply_markup: kb },
      );
    }
  }

  bot.command("donhang", async (ctx) => {
    await sendPendingOrders(ctx.chat.id);
  });

  // Search products to edit price or stock
  bot.command(["tim", "gia"], async (ctx) => {
    const kw = removeDiacritics(ctx.match ?? "").trim();
    if (!kw) {
      await ctx.reply("Cú pháp: <code>/tim chatgpt</code> hoặc <code>/gia netflix</code>", { parse_mode: "HTML" });
      return;
    }

    const admin = createAdminClient();
    const { data: products } = await admin.from("products").select("id, name, product_variants(*)").limit(100);
    const matched = (products ?? []).filter((p) => removeDiacritics(p.name).includes(kw)).slice(0, 5);

    if (matched.length === 0) {
      await ctx.reply("Không tìm thấy sản phẩm phù hợp.");
      return;
    }

    for (const p of matched) {
      const kb = new InlineKeyboard();
      const vars = (p.product_variants ?? []) as { id: string; name: string; sale_price: number; stock_status: string }[];
      vars.forEach((v) => {
        const icon = v.stock_status === "in_stock" ? "🟢" : v.stock_status === "low_stock" ? "🟡" : "🔴";
        kb.text(`${icon} ${v.name} (${formatVND(Number(v.sale_price))})`, `var:view:${v.id}`).row();
      });
      await ctx.reply(`📦 <b>${p.name}</b> — Chọn gói để chỉnh sửa:`, { parse_mode: "HTML", reply_markup: kb });
    }
  });

  // Quick set price: /setgia <variant_id_prefix> <new_price>
  bot.command("setgia", async (ctx) => {
    const parts = (ctx.match ?? "").trim().split(/\s+/);
    if (parts.length < 2) {
      await ctx.reply("Cú pháp: <code>/setgia &lt;mã_gói&gt; &lt;giá_mới&gt;</code>\nVD: <code>/setgia a1b2c3d4 129000</code>", {
        parse_mode: "HTML",
      });
      return;
    }
    const prefix = parts[0].toLowerCase();
    const newPrice = Number(parts[1].replace(/[^\d]/g, ""));
    if (!Number.isFinite(newPrice) || newPrice < 0) {
      await ctx.reply("Giá mới không hợp lệ.");
      return;
    }

    const admin = createAdminClient();
    const { data: allVars } = await admin.from("product_variants").select("id, name, sale_price, products(name)");
    const target = (allVars ?? []).find((v) => v.id.toLowerCase().startsWith(prefix));
    if (!target) {
      await ctx.reply("Không tìm thấy gói sản phẩm với mã này. Dùng /tim để lấy mã gói.");
      return;
    }

    const oldPrice = Number(target.sale_price);
    await admin.from("product_variants").update({ sale_price: newPrice }).eq("id", target.id);
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/", "layout");
    await writeAuditLog({
      actorId: String(ctx.from?.id ?? "telegram"),
      source: "telegram",
      action: "variant.set_price",
      details: { variantId: target.id, oldPrice, newPrice },
    });

    const prodName = (target.products as unknown as { name?: string } | null)?.name ?? "";
    await ctx.reply(
      `✅ Đã cập nhật giá <b>${prodName} — ${target.name}</b>\nCũ: ${formatVND(oldPrice)} → Mới: <b>${formatVND(newPrice)}</b>`,
      { parse_mode: "HTML" },
    );
  });

  // Quick quotation: /baogia Tên Khách | ChatGPT 1T x2, Netflix 1T x1
  bot.command("baogia", async (ctx) => {
    const raw = (ctx.match ?? "").trim();
    if (!raw.includes("|")) {
      await ctx.reply(
        "Cú pháp tạo báo giá nhanh:\n<code>/baogia Tên Khách | ChatGPT 1 Tháng x2, Netflix 1 Tháng x1</code>",
        { parse_mode: "HTML" },
      );
      return;
    }

    const [customerPart, itemsPart] = raw.split("|").map((s) => s.trim());
    if (!customerPart || !itemsPart) {
      await ctx.reply("Thiếu tên khách hàng hoặc danh sách sản phẩm.");
      return;
    }

    const admin = createAdminClient();
    const { data: products } = await admin.from("products").select("id, name, product_variants(*)").eq("is_active", true);

    interface FlatVar {
      prodName: string;
      varName: string;
      price: number;
      search: string;
    }
    const catalog: FlatVar[] = [];
    for (const p of products ?? []) {
      const vars = (p.product_variants ?? []) as { name: string; sale_price: number }[];
      for (const v of vars) {
        catalog.push({
          prodName: p.name,
          varName: v.name,
          price: Number(v.sale_price),
          search: removeDiacritics(`${p.name} ${v.name}`),
        });
      }
    }

    const entries = itemsPart
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const quoteItems: QuotationItem[] = [];

    for (const entry of entries) {
      const qtyMatch = entry.match(/[x×]\s*(\d+)\s*$/i);
      const quantity = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
      const label = qtyMatch ? entry.slice(0, qtyMatch.index).trim() : entry;
      const tokens = removeDiacritics(label).split(/\s+/).filter(Boolean);

      let best: FlatVar | null = null;
      let bestScore = 0;
      for (const c of catalog) {
        const score = tokens.reduce((s, t) => s + (c.search.includes(t) ? 1 : 0), 0);
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }

      if (best && bestScore > 0) {
        quoteItems.push({ name: best.prodName, variant: best.varName, unit_price: best.price, quantity });
      } else {
        quoteItems.push({ name: label, variant: "Tùy chỉnh", unit_price: 0, quantity });
      }
    }

    const total = quoteItems.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const quoteCode = generateCode("BG");

    const { data: created, error } = await admin
      .from("quotations")
      .insert({
        quote_code: quoteCode,
        title: "Báo giá tài khoản số & phần mềm bản quyền",
        customer_name: customerPart,
        items_json: quoteItems,
        total_amount: total,
        discount_amount: 0,
        note: "Báo giá tạo nhanh qua Telegram Admin Bot.",
      })
      .select("*")
      .single();

    if (error || !created) {
      await ctx.reply("Lỗi lưu báo giá vào database.");
      return;
    }

    await writeAuditLog({
      actorId: String(ctx.from?.id ?? "telegram"),
      source: "telegram",
      action: "quotation.create",
      details: { quoteCode, customerName: customerPart, total },
    });

    const summary = quoteItems
      .map((i, idx) => `${idx + 1}. ${i.name} (${i.variant}) × ${i.quantity} = ${formatVND(i.unit_price * i.quantity)}`)
      .join("\n");

    const kb = new InlineKeyboard()
      .text("📄 Xuất PDF", `quote:pdf:${quoteCode}`)
      .text("📊 Xuất Excel", `quote:excel:${quoteCode}`)
      .row()
      .text("🔗 Link Web", `quote:web:${quoteCode}`);

    await ctx.reply(
      `✅ Đã tạo báo giá <b>${quoteCode}</b> cho <b>${customerPart}</b>:\n\n${summary}\n\n💰 <b>Tổng: ${formatVND(total)}</b>\nChọn định dạng xuất:`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  });

  // Callback queries
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const actorId = String(ctx.from?.id ?? "telegram");

    if (data === "menu:orders") {
      await ctx.answerCallbackQuery();
      if (ctx.chat) await sendPendingOrders(ctx.chat.id);
      return;
    }
    if (data === "menu:prices") {
      await ctx.answerCallbackQuery();
      await ctx.reply("Nhập lệnh <code>/tim &lt;tên sản phẩm&gt;</code> (VD: <code>/tim chatgpt</code>) để xem và sửa giá/tồn kho.", {
        parse_mode: "HTML",
      });
      return;
    }
    if (data === "menu:quote") {
      await ctx.answerCallbackQuery();
      await ctx.reply(
        "Nhập lệnh:\n<code>/baogia Tên Khách | ChatGPT 1 Tháng x2, Netflix 1 Tháng x1</code>",
        { parse_mode: "HTML" },
      );
      return;
    }

    // Payout approve / reject actions
    if (data.startsWith("payout:")) {
      const [, action, payoutId] = data.split(":");
      const newStatus = action === "approve" ? "approved" : "rejected";
      const admin = createAdminClient();
      const { data: updated } = await admin
        .from("payout_requests")
        .update({ status: newStatus, processed_at: new Date().toISOString() })
        .eq("id", payoutId)
        .select("request_code, amount")
        .maybeSingle();

      await writeAuditLog({
        actorId,
        source: "telegram",
        action: `payout.${newStatus}`,
        details: { payoutId, newStatus },
      });

      const label = newStatus === "approved" ? "✅ ĐÃ DUYỆT CHUYỂN TIỀN" : "❌ ĐÃ TỪ CHỐI (HOÀN SỐ DƯ)";
      await ctx.answerCallbackQuery({ text: label });
      await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      await ctx.reply(
        `${label} cho lệnh rút <b>${updated?.request_code ?? payoutId}</b> (${formatVND(Number(updated?.amount ?? 0))})`,
        { parse_mode: "HTML" },
      );
      return;
    }

    // Order actions
    if (data.startsWith("order:")) {
      const [, action, orderId] = data.split(":");
      const newStatus = action === "complete" ? "completed" : "refunded";
      const admin = createAdminClient();
      const { data: updated } = await admin
        .from("orders")
        .update({ status: newStatus })
        .eq("id", orderId)
        .select("ticket_code")
        .maybeSingle();

      await writeAuditLog({
        actorId,
        source: "telegram",
        action: `order.${action}`,
        details: { orderId, newStatus },
      });

      const label = newStatus === "completed" ? "✅ ĐÃ XỬ LÝ HOÀN THÀNH" : "❌ ĐÃ HỦY / HOÀN TIỀN";
      await ctx.answerCallbackQuery({ text: label });
      await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      await ctx.reply(`${label} cho đơn <b>${updated?.ticket_code ?? orderId}</b>`, { parse_mode: "HTML" });
      return;
    }

    // Variant view & stock toggle
    if (data.startsWith("var:view:")) {
      const varId = data.slice("var:view:".length);
      const admin = createAdminClient();
      const { data: v } = await admin
        .from("product_variants")
        .select("id, name, sale_price, original_price, stock_status, products(name)")
        .eq("id", varId)
        .maybeSingle();

      await ctx.answerCallbackQuery();
      if (!v) return;
      const prodName = (v.products as unknown as { name?: string } | null)?.name ?? "";
      const shortId = v.id.slice(0, 8);
      const kb = new InlineKeyboard()
        .text("🟢 Còn hàng", `var:stock:${v.id}:in_stock`)
        .text("🟡 Sắp hết", `var:stock:${v.id}:low_stock`)
        .text("🔴 Hết hàng", `var:stock:${v.id}:out_of_stock`);

      await ctx.reply(
        [
          `🏷 <b>${prodName} — ${v.name}</b>`,
          `Giá bán: <b>${formatVND(Number(v.sale_price))}</b> (Gốc: ${formatVND(Number(v.original_price))})`,
          `Trạng thái: <code>${v.stock_status}</code>`,
          ``,
          `Để đổi giá, gửi lệnh:\n<code>/setgia ${shortId} 149000</code>`,
        ].join("\n"),
        { parse_mode: "HTML", reply_markup: kb },
      );
      return;
    }

    if (data.startsWith("var:stock:")) {
      const [, , varId, stock] = data.split(":");
      const admin = createAdminClient();
      await admin.from("product_variants").update({ stock_status: stock }).eq("id", varId);
      revalidateTag("catalog", { expire: 0 });
      revalidatePath("/", "layout");
      await writeAuditLog({
        actorId,
        source: "telegram",
        action: "variant.set_stock",
        details: { variantId: varId, stock },
      });
      await ctx.answerCallbackQuery({ text: `Đã đổi trạng thái sang ${stock}` });
      await ctx.reply(`✅ Đã cập nhật trạng thái gói sang <code>${stock}</code>.`, { parse_mode: "HTML" });
      return;
    }

    // Quotation export actions
    if (data.startsWith("quote:")) {
      const [, format, quoteCode] = data.split(":");
      await ctx.answerCallbackQuery({ text: "Đang xử lý..." });

      if (format === "web") {
        const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.vercel.app").replace(/\/$/, "");
        await ctx.reply(`🔗 Link báo giá:\n${site}/bao-gia/${encodeURIComponent(quoteCode)}`);
        return;
      }

      const admin = createAdminClient();
      const { data: q } = await admin.from("quotations").select("*").eq("quote_code", quoteCode).maybeSingle();
      if (!q) {
        await ctx.reply("Không tìm thấy báo giá.");
        return;
      }

      const { company, vietqr } = await loadSettings();
      if (format === "pdf") {
        const bytes = await generateQuotationPdf(q as unknown as Quotation, company, vietqr);
        await ctx.replyWithDocument(new InputFile(Buffer.from(bytes), `${quoteCode}.pdf`), {
          caption: `📄 Báo giá PDF: ${quoteCode}`,
        });
      } else if (format === "excel") {
        const buf = await generateQuotationExcel(q as unknown as Quotation, company, vietqr);
        await ctx.replyWithDocument(new InputFile(buf, `${quoteCode}.xlsx`), {
          caption: `📊 Báo giá Excel: ${quoteCode}`,
        });
      }
    }
  });

  return bot;
}
