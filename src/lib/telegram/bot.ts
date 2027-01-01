import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { Bot, InlineKeyboard, InputFile } from "grammy";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/auth/rbac";
import { formatVND, removeDiacritics } from "@/lib/format";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, generateCode, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";
import type { OrderStatus } from "@/types/order";
import type { Quotation, QuotationItem } from "@/types/quotation";

const STATE_KEY = "tg_admin_state_v1";
const STATE_TTL_MS = 10 * 60 * 1000;
const PAGE_SIZE = 6;
const USER_PAGE_SIZE = 8;

type PendingAction = "set_price" | "set_orig_price" | "set_image";

interface AdminPendingState {
  action: PendingAction;
  targetId: string;
  label: string;
  expiresAt: number;
}

type OrderGroup = "pending" | "paid" | "done" | "cancelled";

const ORDER_GROUP_META: Record<OrderGroup, { title: string; statuses: OrderStatus[] }> = {
  pending: { title: "⏳ Đơn chưa chuyển khoản", statuses: ["pending_payment"] },
  paid: { title: "💳 Đơn đã chuyển khoản (Chờ xử lý)", statuses: ["paid_processing"] },
  done: { title: "✅ Đơn đã xử lý hoàn thành", statuses: ["completed"] },
  cancelled: { title: "❌ Đơn đã hủy / hoàn tiền", statuses: ["cancelled", "refunded"] },
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "👑 Super Admin",
  admin: "🛡 Admin",
  staff: "🧑‍💼 Staff",
  customer: "👤 Khách hàng",
};

const STOCK_LABELS: Record<string, string> = {
  in_stock: "🟢 Còn hàng",
  low_stock: "🟡 Sắp hết",
  out_of_stock: "🔴 Hết hàng",
};

function escapeHtml(text: string | null | undefined): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getAdminIds(): Set<string> {
  return new Set(
    (process.env.TELEGRAM_ADMIN_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function formatDateVN(iso: string): string {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function parsePriceInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)k$/);
  if (kMatch) {
    const num = Number(kMatch[1].replace(",", "."));
    return Number.isFinite(num) && num >= 0 ? Math.round(num * 1000) : null;
  }
  const digits = cleaned.replace(/[^\d]/g, "");
  if (!digits) return null;
  const num = Number(digits);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function revalidateCatalog() {
  try {
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/", "layout");
  } catch {
    /* ignore outside request lifecycle */
  }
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

async function getPendingState(actorId: string): Promise<AdminPendingState | null> {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", STATE_KEY).maybeSingle();
  const map = (data?.value as Record<string, AdminPendingState> | undefined) ?? {};
  const entry = map[actorId];
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry;
}

async function setPendingState(actorId: string, state: AdminPendingState | null): Promise<void> {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", STATE_KEY).maybeSingle();
  const map: Record<string, AdminPendingState> = { ...((data?.value as Record<string, AdminPendingState> | undefined) ?? {}) };
  const now = Date.now();
  for (const k of Object.keys(map)) {
    if (map[k].expiresAt < now) delete map[k];
  }
  if (state) {
    map[actorId] = state;
  } else {
    delete map[actorId];
  }
  await admin.from("app_settings").upsert({ key: STATE_KEY, value: map }, { onConflict: "key" });
}

function mainMenuKeyboard() {
  return new InlineKeyboard()
    .text("📦 Quản lý Đơn hàng", "menu:orders")
    .text("🛍 Sản phẩm (Giá/Ảnh/Kho)", "menu:prods:0")
    .row()
    .text("👥 Quản trị Người dùng", "menu:users:0")
    .text("📄 Tạo báo giá nhanh", "menu:quote");
}

function buildOrderActionKeyboard(orderId: string, status: string, backGroup?: OrderGroup) {
  const kb = new InlineKeyboard();
  if (status === "pending_payment") {
    kb.text("💳 Đã nhận tiền (Duyệt)", `order:paid:${orderId}`)
      .text("✅ Hoàn thành luôn", `order:complete:${orderId}`)
      .row()
      .text("❌ Hủy đơn", `order:cancel:${orderId}`);
  } else if (status === "paid_processing") {
    kb.text("✅ Xác nhận Đã Xử Lý", `order:complete:${orderId}`)
      .text("❌ Hủy / Hoàn Tiền", `order:refund:${orderId}`);
  } else if (status === "completed") {
    kb.text("↩️ Hoàn tiền đơn này", `order:refund:${orderId}`);
  }
  if (backGroup) {
    kb.row().text("⬅️ Quay lại danh sách", `ord:ls:${backGroup}:0`);
  }
  return kb;
}

export function createTelegramBot(): Bot {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");

  const bot = new Bot(token);
  const whitelist = getAdminIds();

  // Global error handler so Telegram never gets stuck retrying 500s
  bot.catch((err) => {
    console.error("[telegram-bot] Unhandled error:", err.message);
  });

  // Strict whitelist middleware
  bot.use(async (ctx, next) => {
    const uid = ctx.from?.id ? String(ctx.from.id) : "";
    if (!uid || !whitelist.has(uid)) {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery({ text: "Không có quyền truy cập.", show_alert: true }).catch(() => {});
      }
      return;
    }
    await next();
  });

  // ---------- Helper views ----------

  async function sendOrderMenu(chatId: number) {
    const admin = createAdminClient();
    const { data: rows } = await admin.from("orders").select("status");
    const counts = { pending: 0, paid: 0, done: 0, cancelled: 0 };
    for (const r of rows ?? []) {
      if (r.status === "pending_payment") counts.pending++;
      else if (r.status === "paid_processing") counts.paid++;
      else if (r.status === "completed") counts.done++;
      else if (r.status === "cancelled" || r.status === "refunded") counts.cancelled++;
    }

    const kb = new InlineKeyboard()
      .text(`💳 Đã CK - Chờ xử lý (${counts.paid})`, "ord:ls:paid:0")
      .row()
      .text(`⏳ Chưa chuyển khoản (${counts.pending})`, "ord:ls:pending:0")
      .row()
      .text(`✅ Đã xử lý (${counts.done})`, "ord:ls:done:0")
      .text(`❌ Đã hủy/Hoàn (${counts.cancelled})`, "ord:ls:cancelled:0")
      .row()
      .text("🏠 Menu chính", "menu:home");

    await bot.api.sendMessage(
      chatId,
      "📦 <b>QUẢN LÝ ĐƠN HÀNG</b>\nChọn trạng thái đơn hàng muốn xem:",
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  async function sendOrderList(chatId: number, group: OrderGroup, page: number) {
    const meta = ORDER_GROUP_META[group];
    const admin = createAdminClient();
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE;

    const { data: orders } = await admin
      .from("orders")
      .select("id, ticket_code, customer_name, total_amount, status, created_at")
      .in("status", meta.statuses)
      .order("created_at", { ascending: false })
      .range(from, to);

    const list = orders ?? [];
    const hasNext = list.length > PAGE_SIZE;
    const items = list.slice(0, PAGE_SIZE);

    if (items.length === 0) {
      const kb = new InlineKeyboard().text("⬅️ Phân loại đơn", "menu:orders").text("🏠 Menu", "menu:home");
      await bot.api.sendMessage(chatId, `${meta.title}\n\nKhông có đơn hàng nào trong mục này.`, {
        parse_mode: "HTML",
        reply_markup: kb,
      });
      return;
    }

    const lines = items.map(
      (o, idx) =>
        `${from + idx + 1}. <code>${escapeHtml(o.ticket_code)}</code> — <b>${formatVND(Number(o.total_amount))}</b>\n   👤 ${escapeHtml(o.customer_name)} · ${formatDateVN(o.created_at)}`,
    );

    const kb = new InlineKeyboard();
    for (const o of items) {
      kb.text(`🔍 ${o.ticket_code} (${formatVND(Number(o.total_amount))})`, `ord:v:${o.id}`).row();
    }
    if (page > 0 || hasNext) {
      if (page > 0) kb.text("⬅️ Trang trước", `ord:ls:${group}:${page - 1}`);
      if (hasNext) kb.text("Trang sau ➡️", `ord:ls:${group}:${page + 1}`);
      kb.row();
    }
    kb.text("⬅️ Phân loại đơn", "menu:orders").text("🏠 Menu", "menu:home");

    await bot.api.sendMessage(
      chatId,
      `<b>${meta.title}</b> (Trang ${page + 1})\n\n${lines.join("\n\n")}\n\n👇 Bấm vào đơn để xem chi tiết & xử lý:`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  async function sendOrderDetail(chatId: number, orderId: string) {
    const admin = createAdminClient();
    const { data: o } = await admin
      .from("orders")
      .select("id, ticket_code, customer_name, customer_email, customer_phone, total_amount, status, admin_note, created_at, order_items(*)")
      .eq("id", orderId)
      .maybeSingle();

    if (!o) {
      await bot.api.sendMessage(chatId, "❌ Không tìm thấy đơn hàng.");
      return;
    }

    const statusLabel: Record<string, string> = {
      pending_payment: "⏳ Chưa chuyển khoản",
      paid_processing: "💳 Đã chuyển khoản (Chờ xử lý)",
      completed: "✅ Đã xử lý",
      cancelled: "❌ Đã hủy",
      refunded: "↩️ Đã hoàn tiền",
    };

    const items = (o.order_items ?? []) as {
      product_name_snapshot: string;
      variant_name_snapshot: string;
      quantity: number;
      unit_price: number;
    }[];
    const itemLines = items.map(
      (i, idx) =>
        `${idx + 1}. <b>${escapeHtml(i.product_name_snapshot)}</b> — ${escapeHtml(i.variant_name_snapshot)} × ${i.quantity} (${formatVND(Number(i.unit_price) * Number(i.quantity))})`,
    );

    const group: OrderGroup =
      o.status === "pending_payment"
        ? "pending"
        : o.status === "paid_processing"
          ? "paid"
          : o.status === "completed"
            ? "done"
            : "cancelled";

    const text = [
      `🎫 <b>ĐƠN HÀNG ${escapeHtml(o.ticket_code)}</b>`,
      `📌 Trạng thái: <b>${statusLabel[o.status] ?? o.status}</b>`,
      `🕒 Thời gian: ${formatDateVN(o.created_at)}`,
      `👤 Khách hàng: ${escapeHtml(o.customer_name)}`,
      `📧 Email: <code>${escapeHtml(o.customer_email)}</code>`,
      o.customer_phone ? `📱 SĐT/Zalo: <code>${escapeHtml(o.customer_phone)}</code>` : null,
      ``,
      `🛒 <b>Sản phẩm:</b>`,
      ...(itemLines.length > 0 ? itemLines : ["(Không có dòng sản phẩm)"]),
      ``,
      `💰 <b>Tổng cộng: ${formatVND(Number(o.total_amount))}</b>`,
      o.admin_note ? `📝 Ghi chú: ${escapeHtml(o.admin_note)}` : null,
    ]
      .filter((x) => x !== null)
      .join("\n");

    await bot.api.sendMessage(chatId, text, {
      parse_mode: "HTML",
      reply_markup: buildOrderActionKeyboard(o.id, o.status, group),
    });
  }

  async function sendProductList(chatId: number, page: number, keyword?: string) {
    const admin = createAdminClient();
    const { data: allProducts } = await admin
      .from("products")
      .select("id, name, is_active, product_variants(stock_status)")
      .order("name", { ascending: true })
      .limit(200);

    const kw = keyword ? removeDiacritics(keyword).trim() : "";
    const filtered = (allProducts ?? []).filter((p) => !kw || removeDiacritics(p.name).includes(kw));

    if (filtered.length === 0) {
      await bot.api.sendMessage(chatId, "Không tìm thấy sản phẩm phù hợp.");
      return;
    }

    const from = page * USER_PAGE_SIZE;
    const slice = filtered.slice(from, from + USER_PAGE_SIZE);
    const hasNext = from + USER_PAGE_SIZE < filtered.length;

    const kb = new InlineKeyboard();
    for (const p of slice) {
      const vars = (p.product_variants ?? []) as { stock_status: string }[];
      const anyIn = vars.some((v) => v.stock_status !== "out_of_stock");
      const icon = !p.is_active ? "🙈" : anyIn ? "🟢" : "🔴";
      kb.text(`${icon} ${p.name}`, `prd:v:${p.id}`).row();
    }
    if (!kw && (page > 0 || hasNext)) {
      if (page > 0) kb.text("⬅️ Trước", `menu:prods:${page - 1}`);
      if (hasNext) kb.text("Sau ➡️", `menu:prods:${page + 1}`);
      kb.row();
    }
    kb.text("🏠 Menu chính", "menu:home");

    const title = kw
      ? `🔎 <b>KẾT QUẢ TÌM "${escapeHtml(keyword)}"</b> (${filtered.length} SP)`
      : `🛍 <b>DANH SÁCH SẢN PHẨM</b> (Trang ${page + 1}/${Math.max(1, Math.ceil(filtered.length / USER_PAGE_SIZE))})`;

    await bot.api.sendMessage(
      chatId,
      `${title}\n🟢 Còn hàng · 🔴 Hết hàng · 🙈 Đang ẩn\n\n👇 Chọn sản phẩm để sửa <b>giá / ảnh / tồn kho</b> (hoặc gõ <code>/tim tên_sp</code>):`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  async function sendProductDetail(chatId: number, productId: string) {
    const admin = createAdminClient();
    const { data: p } = await admin
      .from("products")
      .select("id, name, slug, thumbnail_url, is_active, product_variants(id, name, sale_price, original_price, stock_status, sort_order)")
      .eq("id", productId)
      .maybeSingle();

    if (!p) {
      await bot.api.sendMessage(chatId, "❌ Không tìm thấy sản phẩm.");
      return;
    }

    const vars = ((p.product_variants ?? []) as {
      id: string;
      name: string;
      sale_price: number;
      original_price: number;
      stock_status: string;
      sort_order: number;
    }[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    const kb = new InlineKeyboard()
      .text("🖼 Đổi hình ảnh", `prd:img:${p.id}`)
      .text(p.is_active ? "🙈 Ẩn SP" : "👁 Hiện SP", `prd:act:${p.id}:${p.is_active ? "0" : "1"}`)
      .row()
      .text("🟢 Tất cả Còn hàng", `prd:stk:${p.id}:in`)
      .text("🔴 Tất cả Hết hàng", `prd:stk:${p.id}:out`)
      .row();

    for (const v of vars) {
      const icon = v.stock_status === "in_stock" ? "🟢" : v.stock_status === "low_stock" ? "🟡" : "🔴";
      kb.text(`${icon} ${v.name} — ${formatVND(Number(v.sale_price))}`, `var:view:${v.id}`).row();
    }
    kb.text("⬅️ Danh sách SP", "menu:prods:0").text("🏠 Menu", "menu:home");

    const caption = [
      `📦 <b>${escapeHtml(p.name)}</b>`,
      `👁 Hiển thị: <b>${p.is_active ? "Đang bán" : "Đang ẩn"}</b>`,
      `🖼 Ảnh: ${p.thumbnail_url ? "Đã có" : "Chưa có"}`,
      `📋 Số gói: <b>${vars.length}</b>`,
      ``,
      `👇 Chọn nút bên dưới để đổi ảnh, bật/tắt còn hàng hoặc chọn gói để sửa giá:`,
    ].join("\n");

    if (p.thumbnail_url && /^https?:\/\//i.test(p.thumbnail_url)) {
      try {
        await bot.api.sendPhoto(chatId, p.thumbnail_url, {
          caption,
          parse_mode: "HTML",
          reply_markup: kb,
        });
        return;
      } catch {
        /* fallback to text message if image URL cannot be fetched by Telegram */
      }
    }

    await bot.api.sendMessage(chatId, caption, { parse_mode: "HTML", reply_markup: kb });
  }

  async function sendVariantDetail(chatId: number, varId: string) {
    const admin = createAdminClient();
    const { data: v } = await admin
      .from("product_variants")
      .select("id, product_id, name, sale_price, original_price, stock_status, products(name)")
      .eq("id", varId)
      .maybeSingle();

    if (!v) {
      await bot.api.sendMessage(chatId, "❌ Không tìm thấy gói sản phẩm.");
      return;
    }

    const prodName = (v.products as unknown as { name?: string } | null)?.name ?? "";
    const shortId = v.id.slice(0, 8);

    const kb = new InlineKeyboard()
      .text("💰 Sửa giá bán", `var:pr:${v.id}`)
      .text("🏷 Sửa giá gốc", `var:opr:${v.id}`)
      .row()
      .text("🟢 Còn hàng", `var:stock:${v.id}:in_stock`)
      .text("🟡 Sắp hết", `var:stock:${v.id}:low_stock`)
      .text("🔴 Hết hàng", `var:stock:${v.id}:out_of_stock`)
      .row()
      .text("⬅️ Về sản phẩm", `prd:v:${v.product_id}`);

    await bot.api.sendMessage(
      chatId,
      [
        `🏷 <b>${escapeHtml(prodName)} — ${escapeHtml(v.name)}</b>`,
        `💰 Giá bán: <b>${formatVND(Number(v.sale_price))}</b>`,
        `🔖 Giá gốc: ${formatVND(Number(v.original_price))}`,
        `📦 Kho: <b>${STOCK_LABELS[v.stock_status] ?? v.stock_status}</b>`,
        ``,
        `Hoặc gõ nhanh: <code>/setgia ${shortId} 149000</code>`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  async function sendUserList(chatId: number, page: number, keyword?: string) {
    const admin = createAdminClient();
    const { data: allUsers } = await admin
      .from("profiles")
      .select("id, email, full_name, role, site_slug, created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    const kw = keyword ? removeDiacritics(keyword).trim() : "";
    const filtered = (allUsers ?? []).filter(
      (u) => !kw || removeDiacritics(`${u.full_name ?? ""} ${u.email ?? ""}`).includes(kw),
    );

    if (filtered.length === 0) {
      await bot.api.sendMessage(chatId, "Không tìm thấy người dùng nào.");
      return;
    }

    const from = page * USER_PAGE_SIZE;
    const slice = filtered.slice(from, from + USER_PAGE_SIZE);
    const hasNext = from + USER_PAGE_SIZE < filtered.length;

    const lines = slice.map(
      (u, idx) =>
        `${from + idx + 1}. <b>${escapeHtml(u.full_name || "(Chưa đặt tên)")}</b> — ${ROLE_LABELS[u.role] ?? u.role}\n   📧 <code>${escapeHtml(u.email)}</code>`,
    );

    const kb = new InlineKeyboard();
    for (const u of slice) {
      const tag = u.role === "super_admin" ? "👑" : u.role === "admin" ? "🛡" : u.role === "staff" ? "🧑‍💼" : "👤";
      const label = (u.full_name || u.email || u.id.slice(0, 8)).slice(0, 28);
      kb.text(`${tag} ${label}`, `usr:v:${u.id}`).row();
    }
    if (!kw && (page > 0 || hasNext)) {
      if (page > 0) kb.text("⬅️ Trước", `menu:users:${page - 1}`);
      if (hasNext) kb.text("Sau ➡️", `menu:users:${page + 1}`);
      kb.row();
    }
    kb.text("🏠 Menu chính", "menu:home");

    const title = kw
      ? `🔎 <b>TÌM NGƯỜI DÙNG "${escapeHtml(keyword)}"</b> (${filtered.length})`
      : `👥 <b>DANH SÁCH NGƯỜI DÙNG</b> (Tổng: ${filtered.length} · Trang ${page + 1}/${Math.max(1, Math.ceil(filtered.length / USER_PAGE_SIZE))})`;

    await bot.api.sendMessage(
      chatId,
      `${title}\n\n${lines.join("\n")}\n\n👇 Bấm vào người dùng để xem chi tiết & phân quyền (hoặc gõ <code>/users email</code>):`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  async function sendUserDetail(chatId: number, userId: string) {
    const admin = createAdminClient();
    const [{ data: u }, { count: orderCount }] = await Promise.all([
      admin.from("profiles").select("id, email, full_name, role, site_slug, created_at").eq("id", userId).maybeSingle(),
      admin.from("orders").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]);

    if (!u) {
      await bot.api.sendMessage(chatId, "❌ Không tìm thấy người dùng.");
      return;
    }

    const kb = new InlineKeyboard()
      .text("👤 Customer", `usr:r:${u.id}:customer`)
      .text("🧑‍💼 Staff", `usr:r:${u.id}:staff`)
      .row()
      .text("🛡 Admin", `usr:r:${u.id}:admin`)
      .text("👑 Super Admin", `usr:r:${u.id}:super_admin`)
      .row()
      .text("⬅️ Danh sách User", "menu:users:0")
      .text("🏠 Menu", "menu:home");

    await bot.api.sendMessage(
      chatId,
      [
        `👤 <b>THÔNG TIN NGƯỜI DÙNG</b>`,
        `• Họ tên: <b>${escapeHtml(u.full_name || "(Chưa đặt tên)")}</b>`,
        `• Email: <code>${escapeHtml(u.email)}</code>`,
        `• Vai trò hiện tại: <b>${ROLE_LABELS[u.role] ?? u.role}</b>`,
        `• Site: <code>${escapeHtml(u.site_slug || "main")}</code>`,
        `• Số đơn hàng: <b>${orderCount ?? 0}</b>`,
        `• Ngày tham gia: ${formatDateVN(u.created_at)}`,
        ``,
        `👇 Chọn vai trò mới nếu muốn đổi quyền:`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: kb },
    );
  }

  // ---------- Commands ----------

  bot.command(["start", "menu"], async (ctx) => {
    await ctx.reply(
      [
        "⚡ <b>HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ — ADMIN BOT</b>",
        "",
        "Các lệnh nhanh:",
        "• /donhang — Quản lý đơn hàng theo trạng thái",
        "• /sp hoặc /tim &lt;từ khóa&gt; — Sửa giá, hình ảnh, còn/hết hàng",
        "• /setgia &lt;mã_gói&gt; &lt;giá_mới&gt; — Cập nhật giá nhanh",
        "• /users [từ khóa] — Danh sách & phân quyền người dùng",
        "• /baogia Tên Khách | ChatGPT 1T x2, Netflix 1T x1",
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: mainMenuKeyboard() },
    );
  });

  bot.command("donhang", async (ctx) => {
    await sendOrderMenu(ctx.chat.id);
  });

  bot.command(["sp", "sanpham"], async (ctx) => {
    const kw = (ctx.match ?? "").trim();
    await sendProductList(ctx.chat.id, 0, kw || undefined);
  });

  bot.command(["tim", "gia"], async (ctx) => {
    const kw = (ctx.match ?? "").trim();
    if (!kw) {
      await sendProductList(ctx.chat.id, 0);
      return;
    }
    await sendProductList(ctx.chat.id, 0, kw);
  });

  bot.command(["users", "nguoidung"], async (ctx) => {
    const kw = (ctx.match ?? "").trim();
    await sendUserList(ctx.chat.id, 0, kw || undefined);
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
    const newPrice = parsePriceInput(parts[1]);
    if (newPrice === null) {
      await ctx.reply("Giá mới không hợp lệ.");
      return;
    }

    const admin = createAdminClient();
    const { data: allVars } = await admin.from("product_variants").select("id, name, sale_price, products(name)");
    const target = (allVars ?? []).find((v) => v.id.toLowerCase().startsWith(prefix));
    if (!target) {
      await ctx.reply("Không tìm thấy gói sản phẩm với mã này. Dùng /sp hoặc /tim để chọn gói.");
      return;
    }

    const oldPrice = Number(target.sale_price);
    await admin.from("product_variants").update({ sale_price: newPrice }).eq("id", target.id);
    revalidateCatalog();
    await writeAuditLog({
      actorId: String(ctx.from?.id ?? "telegram"),
      source: "telegram",
      action: "variant.set_price",
      details: { variantId: target.id, oldPrice, newPrice },
    });

    const prodName = (target.products as unknown as { name?: string } | null)?.name ?? "";
    await ctx.reply(
      `✅ Đã cập nhật giá <b>${escapeHtml(prodName)} — ${escapeHtml(target.name)}</b>\nCũ: ${formatVND(oldPrice)} → Mới: <b>${formatVND(newPrice)}</b>`,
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
      .map((i, idx) => `${idx + 1}. ${escapeHtml(i.name)} (${escapeHtml(i.variant)}) × ${i.quantity} = ${formatVND(i.unit_price * i.quantity)}`)
      .join("\n");

    const kb = new InlineKeyboard()
      .text("📄 Xuất PDF", `quote:pdf:${quoteCode}`)
      .text("📊 Xuất Excel", `quote:excel:${quoteCode}`)
      .row()
      .text("🔗 Link Web", `quote:web:${quoteCode}`);

    await ctx.reply(
      `✅ Đã tạo báo giá <b>${escapeHtml(quoteCode)}</b> cho <b>${escapeHtml(customerPart)}</b>:\n\n${summary}\n\n💰 <b>Tổng: ${formatVND(total)}</b>\nChọn định dạng xuất:`,
      { parse_mode: "HTML", reply_markup: kb },
    );
  });

  // ---------- Interactive photo / text input for pending state ----------

  bot.on("message:photo", async (ctx) => {
    const actorId = String(ctx.from?.id ?? "");
    const state = await getPendingState(actorId);
    if (!state || state.action !== "set_image") {
      await ctx.reply("💡 Để đổi ảnh sản phẩm, hãy mở /sp → chọn sản phẩm → bấm <b>🖼 Đổi hình ảnh</b> trước khi gửi ảnh.", {
        parse_mode: "HTML",
      });
      return;
    }

    const photos = ctx.message.photo;
    const best = photos[photos.length - 1];
    if (!best) return;

    try {
      const file = await ctx.api.getFile(best.file_id);
      if (!file.file_path) {
        await ctx.reply("❌ Không lấy được file ảnh từ Telegram.");
        return;
      }

      const fileRes = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
      if (!fileRes.ok) {
        await ctx.reply("❌ Lỗi tải ảnh từ Telegram.");
        return;
      }

      const buffer = Buffer.from(await fileRes.arrayBuffer());
      const ext = (file.file_path.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const contentType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      const storagePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const admin = createAdminClient();
      const { error: upErr } = await admin.storage.from("product-images").upload(storagePath, buffer, {
        contentType,
        upsert: false,
      });
      if (upErr) {
        await ctx.reply(`❌ Lỗi upload ảnh lên Storage: ${escapeHtml(upErr.message)}`, { parse_mode: "HTML" });
        return;
      }

      const { data: pub } = admin.storage.from("product-images").getPublicUrl(storagePath);
      const { error: dbErr } = await admin
        .from("products")
        .update({ thumbnail_url: pub.publicUrl })
        .eq("id", state.targetId);

      if (dbErr) {
        await ctx.reply(`❌ Lỗi lưu link ảnh vào DB: ${escapeHtml(dbErr.message)}`, { parse_mode: "HTML" });
        return;
      }

      revalidateCatalog();
      await Promise.allSettled([
        setPendingState(actorId, null),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "product.set_image",
          details: { productId: state.targetId, thumbnailUrl: pub.publicUrl },
        }),
      ]);

      const kb = new InlineKeyboard().text("📦 Xem lại sản phẩm", `prd:v:${state.targetId}`);
      await ctx.reply(`✅ Đã cập nhật hình ảnh mới cho <b>${escapeHtml(state.label)}</b>!`, {
        parse_mode: "HTML",
        reply_markup: kb,
      });
    } catch (e) {
      await ctx.reply(`❌ Có lỗi khi xử lý ảnh: ${escapeHtml(e instanceof Error ? e.message : "Unknown")}`, {
        parse_mode: "HTML",
      });
    }
  });

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (text.startsWith("/")) return;

    const actorId = String(ctx.from?.id ?? "");
    const state = await getPendingState(actorId);
    if (!state) return;

    const admin = createAdminClient();

    if (state.action === "set_price" || state.action === "set_orig_price") {
      const newPrice = parsePriceInput(text);
      if (newPrice === null) {
        await ctx.reply("❌ Giá không hợp lệ. Nhập số tiền (VD: <code>149000</code> hoặc <code>149k</code>).", {
          parse_mode: "HTML",
        });
        return;
      }

      const field = state.action === "set_price" ? "sale_price" : "original_price";
      const { data: v, error } = await admin
        .from("product_variants")
        .update({ [field]: newPrice })
        .eq("id", state.targetId)
        .select("id, product_id, name")
        .maybeSingle();

      if (error || !v) {
        await ctx.reply("❌ Không cập nhật được giá gói sản phẩm.");
        return;
      }

      revalidateCatalog();
      await Promise.allSettled([
        setPendingState(actorId, null),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: state.action === "set_price" ? "variant.set_price" : "variant.set_original_price",
          details: { variantId: state.targetId, newPrice },
        }),
      ]);

      const kb = new InlineKeyboard()
        .text("🏷 Xem lại gói", `var:view:${v.id}`)
        .text("📦 Về sản phẩm", `prd:v:${v.product_id}`);
      const kind = state.action === "set_price" ? "giá bán" : "giá gốc";
      await ctx.reply(`✅ Đã cập nhật ${kind} cho <b>${escapeHtml(state.label)}</b> → <b>${formatVND(newPrice)}</b>`, {
        parse_mode: "HTML",
        reply_markup: kb,
      });
      return;
    }

    if (state.action === "set_image") {
      if (!/^https?:\/\/\S+/i.test(text)) {
        await ctx.reply("❌ Vui lòng gửi <b>1 tấm ảnh trực tiếp</b> hoặc dán link ảnh bắt đầu bằng <code>https://</code>.", {
          parse_mode: "HTML",
        });
        return;
      }

      const { error } = await admin.from("products").update({ thumbnail_url: text }).eq("id", state.targetId);
      if (error) {
        await ctx.reply("❌ Lỗi lưu link ảnh.");
        return;
      }

      revalidateCatalog();
      await Promise.allSettled([
        setPendingState(actorId, null),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "product.set_image",
          details: { productId: state.targetId, thumbnailUrl: text },
        }),
      ]);

      const kb = new InlineKeyboard().text("📦 Xem lại sản phẩm", `prd:v:${state.targetId}`);
      await ctx.reply(`✅ Đã cập nhật link ảnh mới cho <b>${escapeHtml(state.label)}</b>!`, {
        parse_mode: "HTML",
        reply_markup: kb,
      });
    }
  });

  // ---------- Callback queries (fast answerCallbackQuery + safe edits) ----------

  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const actorId = String(ctx.from?.id ?? "telegram");
    const chatId = ctx.chat?.id;

    const ack = (text?: string) => ctx.answerCallbackQuery(text ? { text } : undefined).catch(() => {});

    if (data === "menu:home") {
      await ack();
      await ctx.reply("⚡ <b>MENU QUẢN TRỊ ADMIN BOT</b>", {
        parse_mode: "HTML",
        reply_markup: mainMenuKeyboard(),
      });
      return;
    }

    if (data === "cancel:state") {
      await Promise.allSettled([ack("Đã hủy thao tác"), setPendingState(actorId, null)]);
      await ctx.reply("❎ Đã hủy thao tác đang chờ.");
      return;
    }

    if (data === "menu:orders") {
      await ack();
      if (chatId) await sendOrderMenu(chatId);
      return;
    }

    if (data === "menu:prices" || data.startsWith("menu:prods:")) {
      const page = data.startsWith("menu:prods:") ? Math.max(0, Number(data.split(":")[2] ?? 0)) : 0;
      await ack();
      if (chatId) await sendProductList(chatId, page);
      return;
    }

    if (data.startsWith("menu:users:")) {
      const page = Math.max(0, Number(data.split(":")[2] ?? 0));
      await ack();
      if (chatId) await sendUserList(chatId, page);
      return;
    }

    if (data === "menu:quote") {
      await ack();
      await ctx.reply(
        "Nhập lệnh:\n<code>/baogia Tên Khách | ChatGPT 1 Tháng x2, Netflix 1 Tháng x1</code>",
        { parse_mode: "HTML" },
      );
      return;
    }

    // Order list & detail
    if (data.startsWith("ord:ls:")) {
      const [, , grp, pg] = data.split(":");
      await ack();
      if (chatId && grp in ORDER_GROUP_META) {
        await sendOrderList(chatId, grp as OrderGroup, Math.max(0, Number(pg ?? 0)));
      }
      return;
    }

    if (data.startsWith("ord:v:")) {
      const orderId = data.slice("ord:v:".length);
      await ack();
      if (chatId) await sendOrderDetail(chatId, orderId);
      return;
    }

    // Order status actions — FAST: acknowledge immediately, update DB, then parallel audit + UI update
    if (data.startsWith("order:")) {
      const [, action, orderId] = data.split(":");
      const statusMap: Record<string, { status: OrderStatus; label: string }> = {
        paid: { status: "paid_processing", label: "💳 ĐÃ XÁC NHẬN NHẬN TIỀN" },
        complete: { status: "completed", label: "✅ ĐÃ XỬ LÝ HOÀN THÀNH" },
        cancel: { status: "cancelled", label: "❌ ĐÃ HỦY ĐƠN HÀNG" },
        refund: { status: "refunded", label: "❌ ĐÃ HỦY / HOÀN TIỀN" },
      };
      const mapped = statusMap[action];
      if (!mapped || !orderId) {
        await ack("Thao tác không hợp lệ");
        return;
      }

      // Stop button loading spinner IMMEDIATELY (don't wait for audit log / message edit)
      const admin = createAdminClient();
      const [dbRes] = await Promise.all([
        admin.from("orders").update({ status: mapped.status }).eq("id", orderId).select("ticket_code").maybeSingle(),
        ack(mapped.label),
      ]);

      const ticket = dbRes.data?.ticket_code ?? orderId;
      await Promise.allSettled([
        ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {}),
        ctx.reply(`${mapped.label} cho đơn <b>${escapeHtml(ticket)}</b>`, { parse_mode: "HTML" }),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: `order.${action}`,
          details: { orderId, newStatus: mapped.status },
        }),
      ]);
      return;
    }

    // Payout approve / reject actions — FAST
    if (data.startsWith("payout:")) {
      const [, action, payoutId] = data.split(":");
      const newStatus = action === "approve" ? "approved" : "rejected";
      const label = newStatus === "approved" ? "✅ ĐÃ DUYỆT CHUYỂN TIỀN" : "❌ ĐÃ TỪ CHỐI (HOÀN SỐ DƯ)";
      const admin = createAdminClient();

      const [dbRes] = await Promise.all([
        admin
          .from("payout_requests")
          .update({ status: newStatus, processed_at: new Date().toISOString() })
          .eq("id", payoutId)
          .select("request_code, amount")
          .maybeSingle(),
        ack(label),
      ]);

      await Promise.allSettled([
        ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {}),
        ctx.reply(
          `${label} cho lệnh rút <b>${escapeHtml(dbRes.data?.request_code ?? payoutId)}</b> (${formatVND(Number(dbRes.data?.amount ?? 0))})`,
          { parse_mode: "HTML" },
        ),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: `payout.${newStatus}`,
          details: { payoutId, newStatus },
        }),
      ]);
      return;
    }

    // Product detail, image, bulk stock, active toggle
    if (data.startsWith("prd:v:")) {
      const productId = data.slice("prd:v:".length);
      await ack();
      if (chatId) await sendProductDetail(chatId, productId);
      return;
    }

    if (data.startsWith("prd:img:")) {
      const productId = data.slice("prd:img:".length);
      const admin = createAdminClient();
      const [{ data: p }] = await Promise.all([
        admin.from("products").select("id, name").eq("id", productId).maybeSingle(),
        ack(),
      ]);
      if (!p) return;

      await setPendingState(actorId, {
        action: "set_image",
        targetId: p.id,
        label: p.name,
        expiresAt: Date.now() + STATE_TTL_MS,
      });

      const kb = new InlineKeyboard().text("❎ Hủy", "cancel:state");
      await ctx.reply(
        `🖼 Gửi <b>1 tấm ảnh mới</b> (hoặc dán link ảnh <code>https://...</code>) cho sản phẩm <b>${escapeHtml(p.name)}</b> ngay bây giờ:`,
        { parse_mode: "HTML", reply_markup: kb },
      );
      return;
    }

    if (data.startsWith("prd:stk:")) {
      const [, , productId, mode] = data.split(":");
      const stock = mode === "in" ? "in_stock" : "out_of_stock";
      const label = mode === "in" ? "🟢 Đã chuyển toàn bộ sang Còn hàng" : "🔴 Đã chuyển toàn bộ sang Hết hàng";
      const admin = createAdminClient();

      await Promise.all([
        admin.from("product_variants").update({ stock_status: stock }).eq("product_id", productId),
        ack(label),
      ]);
      revalidateCatalog();
      await Promise.allSettled([
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "product.set_all_stock",
          details: { productId, stock },
        }),
        chatId ? sendProductDetail(chatId, productId) : Promise.resolve(),
      ]);
      return;
    }

    if (data.startsWith("prd:act:")) {
      const [, , productId, val] = data.split(":");
      const isActive = val === "1";
      const label = isActive ? "👁 Đã bật hiển thị sản phẩm" : "🙈 Đã ẩn sản phẩm";
      const admin = createAdminClient();

      await Promise.all([
        admin.from("products").update({ is_active: isActive }).eq("id", productId),
        ack(label),
      ]);
      revalidateCatalog();
      await Promise.allSettled([
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "product.toggle_active",
          details: { productId, isActive },
        }),
        chatId ? sendProductDetail(chatId, productId) : Promise.resolve(),
      ]);
      return;
    }

    // Variant view, price edit, stock toggle
    if (data.startsWith("var:view:")) {
      const varId = data.slice("var:view:".length);
      await ack();
      if (chatId) await sendVariantDetail(chatId, varId);
      return;
    }

    if (data.startsWith("var:pr:") || data.startsWith("var:opr:")) {
      const isOrig = data.startsWith("var:opr:");
      const varId = data.slice(isOrig ? "var:opr:".length : "var:pr:".length);
      const admin = createAdminClient();
      const [{ data: v }] = await Promise.all([
        admin.from("product_variants").select("id, name, sale_price, original_price, products(name)").eq("id", varId).maybeSingle(),
        ack(),
      ]);
      if (!v) return;

      const prodName = (v.products as unknown as { name?: string } | null)?.name ?? "";
      const label = `${prodName} — ${v.name}`;
      await setPendingState(actorId, {
        action: isOrig ? "set_orig_price" : "set_price",
        targetId: v.id,
        label,
        expiresAt: Date.now() + STATE_TTL_MS,
      });

      const currentVal = isOrig ? Number(v.original_price) : Number(v.sale_price);
      const kind = isOrig ? "giá gốc" : "giá bán";
      const kb = new InlineKeyboard().text("❎ Hủy", "cancel:state");
      await ctx.reply(
        `💰 Nhập <b>${kind} mới</b> cho <b>${escapeHtml(label)}</b>\n(Hiện tại: ${formatVND(currentVal)} — VD gõ <code>149000</code> hoặc <code>149k</code>):`,
        { parse_mode: "HTML", reply_markup: kb },
      );
      return;
    }

    if (data.startsWith("var:stock:")) {
      const [, , varId, stock] = data.split(":");
      const label = `Đã đổi sang ${STOCK_LABELS[stock] ?? stock}`;
      const admin = createAdminClient();

      await Promise.all([
        admin.from("product_variants").update({ stock_status: stock }).eq("id", varId),
        ack(label),
      ]);
      revalidateCatalog();
      await Promise.allSettled([
        ctx.reply(`✅ ${label}.`),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "variant.set_stock",
          details: { variantId: varId, stock },
        }),
      ]);
      return;
    }

    // User detail & role update
    if (data.startsWith("usr:v:")) {
      const userId = data.slice("usr:v:".length);
      await ack();
      if (chatId) await sendUserDetail(chatId, userId);
      return;
    }

    if (data.startsWith("usr:r:")) {
      const [, , userId, newRole] = data.split(":");
      if (!["customer", "staff", "admin", "super_admin"].includes(newRole)) {
        await ack("Vai trò không hợp lệ");
        return;
      }
      const admin = createAdminClient();
      const [res] = await Promise.all([
        admin.from("profiles").update({ role: newRole }).eq("id", userId).select("email, full_name").maybeSingle(),
        ack(`Đã đổi quyền → ${ROLE_LABELS[newRole] ?? newRole}`),
      ]);

      await Promise.allSettled([
        ctx.reply(
          `✅ Đã đổi quyền của <b>${escapeHtml(res.data?.full_name || res.data?.email || userId)}</b> sang <b>${ROLE_LABELS[newRole] ?? newRole}</b>`,
          { parse_mode: "HTML" },
        ),
        writeAuditLog({
          actorId,
          source: "telegram",
          action: "user.role_change",
          details: { targetUserId: userId, newRole },
        }),
      ]);
      return;
    }

    // Quotation export actions (dynamic imports keep normal webhook cold starts fast)
    if (data.startsWith("quote:")) {
      const [, format, quoteCode] = data.split(":");
      await ack("Đang xử lý...");

      if (format === "web") {
        const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.shop").replace(/\/$/, "");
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
        const { generateQuotationPdf } = await import("@/lib/quotation/pdf");
        const bytes = await generateQuotationPdf(q as unknown as Quotation, company, vietqr);
        await ctx.replyWithDocument(new InputFile(Buffer.from(bytes), `${quoteCode}.pdf`), {
          caption: `📄 Báo giá PDF: ${quoteCode}`,
        });
      } else if (format === "excel") {
        const { generateQuotationExcel } = await import("@/lib/quotation/excel");
        const buf = await generateQuotationExcel(q as unknown as Quotation, company, vietqr);
        await ctx.replyWithDocument(new InputFile(buf, `${quoteCode}.xlsx`), {
          caption: `📊 Báo giá Excel: ${quoteCode}`,
        });
      }
    }
  });

  return bot;
}
