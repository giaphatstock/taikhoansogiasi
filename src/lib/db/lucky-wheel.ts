import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeLuckyWheelConfig,
  type LuckyWheelBlockedAttempt,
  type LuckyWheelConfig,
  type LuckyWheelPrize,
  type LuckyWheelSpinRecord,
  type LuckyWheelSpinSource,
} from "@/lib/lucky-wheel";
import {
  canonicalizeEmail,
  evaluateFraudRisk,
  loadUserSignalsMap,
  recordUserSignals,
  type RawClientFingerprint,
} from "@/lib/anti-fraud";
import { extractClientIp } from "@/lib/db/affiliate";
import { generateCouponCode, type CouponRecord } from "@/lib/coupons";
import { loadAllCoupons, saveAllCoupons } from "@/lib/db/coupons";

const CONFIG_KEY = "lucky_wheel_config_v1";
const SPINS_KEY = "lucky_wheel_spins_v1";
const FREE_CLAIMS_KEY = "lucky_wheel_free_claims_v1";
const PURCHASE_GRANTS_KEY = "lucky_wheel_purchase_grants_v1";
const BLOCKED_KEY = "lucky_wheel_blocked_v1";

interface FreeClaimEntry {
  user_id: string;
  email: string;
  claimed_at: string;
}

interface PurchaseSpinGrant {
  order_id: string;
  ticket_code: string;
  user_id: string | null;
  email: string;
  site_slug: string;
  spins_granted: number;
  granted_at: string;
}

async function readSetting<T>(key: string, fallback: T): Promise<T> {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", key).maybeSingle();
  if (data?.value === undefined || data?.value === null) return fallback;
  return data.value as T;
}

async function writeSetting(key: string, value: unknown): Promise<{ error: string | null }> {
  const admin = createAdminClient();
  const { error } = await admin.from("app_settings").upsert({ key, value });
  return { error: error ? error.message : null };
}

export async function getLuckyWheelConfig(): Promise<LuckyWheelConfig> {
  const raw = await readSetting<Partial<LuckyWheelConfig> | null>(CONFIG_KEY, null);
  return normalizeLuckyWheelConfig(raw);
}

export async function saveLuckyWheelConfig(next: Partial<LuckyWheelConfig>): Promise<{
  config: LuckyWheelConfig;
  error: string | null;
}> {
  const normalized = normalizeLuckyWheelConfig({
    ...next,
    updated_at: new Date().toISOString(),
  });
  const { error } = await writeSetting(CONFIG_KEY, normalized);
  return { config: normalized, error };
}

export function isLuckyWheelEnabledForSite(config: LuckyWheelConfig, siteSlug: string): boolean {
  if (!config.enabled) return false;
  const clean = siteSlug.trim().toLowerCase() || "main";
  return config.enabled_sites.includes(clean);
}

export async function loadAllLuckyWheelSpins(): Promise<LuckyWheelSpinRecord[]> {
  const arr = await readSetting<LuckyWheelSpinRecord[]>(SPINS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export async function loadBlockedAttempts(): Promise<LuckyWheelBlockedAttempt[]> {
  const arr = await readSetting<LuckyWheelBlockedAttempt[]>(BLOCKED_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

async function appendBlockedAttempt(entry: Omit<LuckyWheelBlockedAttempt, "id" | "created_at">): Promise<void> {
  try {
    const existing = await loadBlockedAttempts();
    // Deduplicate rapid repeated logs from same user/email + reason within 10 minutes
    const cutoff = Date.now() - 10 * 60 * 1000;
    const dup = existing.find(
      (b) =>
        b.email === entry.email &&
        b.reason === entry.reason &&
        new Date(b.created_at).getTime() >= cutoff,
    );
    if (dup) return;

    const next: LuckyWheelBlockedAttempt = {
      ...entry,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    await writeSetting(BLOCKED_KEY, [next, ...existing].slice(0, 300));
  } catch {
    /* non-blocking fraud log */
  }
}

/**
 * Idempotently grants purchase spins when an order is paid/completed
 * on or after `config.purchase_spin_start_date` (default 2027-01-01 00:00 +07:00).
 */
export async function grantPurchaseSpinForOrder(orderId: string): Promise<boolean> {
  if (!orderId || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;

  const [config, grants] = await Promise.all([
    getLuckyWheelConfig(),
    readSetting<Record<string, PurchaseSpinGrant>>(PURCHASE_GRANTS_KEY, {}),
  ]);

  if (!config.purchase_spin_enabled || config.spins_per_paid_order <= 0) return false;
  if (grants[orderId]) return false;

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, ticket_code, user_id, customer_email, status, created_at, partner_id, partners(slug)")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) return false;
  if (order.status !== "paid_processing" && order.status !== "completed") return false;

  const startMs = Date.parse(config.purchase_spin_start_date);
  const orderMs = Date.parse(order.created_at);
  if (Number.isFinite(startMs) && Number.isFinite(orderMs) && orderMs < startMs) {
    return false;
  }

  const partnerSlug = (order.partners as unknown as { slug?: string } | null)?.slug;
  const siteSlug = (partnerSlug ?? "").trim().toLowerCase() || "main";

  grants[orderId] = {
    order_id: order.id,
    ticket_code: order.ticket_code,
    user_id: order.user_id ?? null,
    email: (order.customer_email ?? "").trim().toLowerCase(),
    site_slug: siteSlug,
    spins_granted: config.spins_per_paid_order,
    granted_at: new Date().toISOString(),
  };

  await writeSetting(PURCHASE_GRANTS_KEY, grants);
  return true;
}

/**
 * Ensures any paid/completed orders by this user on or after `purchase_spin_start_date`
 * are reflected in `lucky_wheel_purchase_grants_v1` (handles orders placed before deployment).
 */
async function syncUserPurchaseSpins(
  userId: string,
  email: string,
  config: LuckyWheelConfig,
): Promise<PurchaseSpinGrant[]> {
  const grants = await readSetting<Record<string, PurchaseSpinGrant>>(PURCHASE_GRANTS_KEY, {});
  const cleanEmail = email.trim().toLowerCase();

  if (config.purchase_spin_enabled && config.spins_per_paid_order > 0) {
    const admin = createAdminClient();
    const { data: orders } = await admin
      .from("orders")
      .select("id, ticket_code, user_id, customer_email, status, created_at, partner_id, partners(slug)")
      .in("status", ["paid_processing", "completed"])
      .gte("created_at", config.purchase_spin_start_date)
      .or(`user_id.eq.${userId},customer_email.ilike.${cleanEmail}`)
      .limit(100);

    let changed = false;
    for (const o of orders ?? []) {
      if (grants[o.id]) continue;
      const partnerSlug = (o.partners as unknown as { slug?: string } | null)?.slug;
      grants[o.id] = {
        order_id: o.id,
        ticket_code: o.ticket_code,
        user_id: o.user_id ?? userId,
        email: (o.customer_email ?? cleanEmail).trim().toLowerCase(),
        site_slug: (partnerSlug ?? "").trim().toLowerCase() || "main",
        spins_granted: config.spins_per_paid_order,
        granted_at: new Date().toISOString(),
      };
      changed = true;
    }
    if (changed) {
      await writeSetting(PURCHASE_GRANTS_KEY, grants);
    }
  }

  return Object.values(grants).filter(
    (g) => g.user_id === userId || (cleanEmail && g.email.toLowerCase() === cleanEmail),
  );
}

function buildIdentitySignalKeys(params: {
  ip?: string | null;
  deviceId?: string | null;
  fpHash?: string | null;
  canonicalEmail?: string | null;
  historicalIps?: string[];
  historicalDevices?: string[];
  historicalFps?: string[];
  historicalEmails?: string[];
}): { key: string; label: string }[] {
  const seen = new Set<string>();
  const out: { key: string; label: string }[] = [];
  const push = (prefix: string, val: string | null | undefined, label: string) => {
    const clean = (val ?? "").trim();
    if (!clean) return;
    const k = `${prefix}:${clean}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ key: k, label });
  };

  push("ip", params.ip, "Địa chỉ IP");
  push("did", params.deviceId, "Thiết bị");
  push("fp", params.fpHash, "Trình duyệt (Fingerprint)");
  push("email", params.canonicalEmail, "Email chuẩn hóa");

  for (const x of params.historicalIps ?? []) push("ip", x, "Địa chỉ IP (lịch sử)");
  for (const x of params.historicalDevices ?? []) push("did", x, "Thiết bị (lịch sử)");
  for (const x of params.historicalFps ?? []) push("fp", x, "Trình duyệt (lịch sử)");
  for (const x of params.historicalEmails ?? []) push("email", x, "Email chuẩn hóa (lịch sử)");

  return out;
}

export interface UserWheelState {
  freeSpinsTotal: number;
  freeSpinsUsed: number;
  freeSpinsRemaining: number;
  purchaseSpinsTotal: number;
  purchaseSpinsUsed: number;
  purchaseSpinsRemaining: number;
  totalSpinsRemaining: number;
  freeSpinBlockedReason: string | null;
  matchedSignalLabel: string | null;
  mySpins: LuckyWheelSpinRecord[];
  ip: string | null;
  deviceId: string | null;
  fpHash: string | null;
}

export async function evaluateUserWheelState(params: {
  req: Request;
  userId: string;
  email: string;
  siteSlug: string;
  fp?: RawClientFingerprint | null;
  config: LuckyWheelConfig;
  logBlocked?: boolean;
}): Promise<UserWheelState> {
  const { req, userId, email, siteSlug, fp, config, logBlocked } = params;
  const ip = extractClientIp(req);
  const deviceId = (fp?.device_id ?? "").trim() || null;
  const fpHash = (fp?.fp_hash ?? "").trim() || null;
  const canonEmail = canonicalizeEmail(email);

  // Always record live signals so future multi-account attempts are caught cross-feature (Affiliate + Lucky Wheel)
  await recordUserSignals({
    userId,
    email,
    ip,
    deviceId,
    fpHash,
  }).catch(() => {});

  const [spins, freeClaims, signalsMap, userGrants] = await Promise.all([
    loadAllLuckyWheelSpins(),
    readSetting<Record<string, FreeClaimEntry>>(FREE_CLAIMS_KEY, {}),
    loadUserSignalsMap(),
    syncUserPurchaseSpins(userId, email, config),
  ]);

  const mySpins = spins.filter((s) => s.user_id === userId);
  const freeSpinsUsed = mySpins.filter((s) => s.spin_source === "free").length;
  const purchaseSpinsUsed = mySpins.filter((s) => s.spin_source === "purchase").length;
  const purchaseSpinsTotal = userGrants.reduce((sum, g) => sum + Number(g.spins_granted || 0), 0);

  // Multi-layer anti-fraud check for free spins
  let freeSpinBlockedReason: string | null = null;
  let matchedSignalLabel: string | null = null;

  const userHistorical = signalsMap[`uid:${userId}`] ?? signalsMap[`email:${canonEmail}`];
  const candidateKeys = buildIdentitySignalKeys({
    ip,
    deviceId,
    fpHash,
    canonicalEmail: canonEmail,
    historicalIps: userHistorical?.ips,
    historicalDevices: userHistorical?.devices,
    historicalFps: userHistorical?.fps,
    historicalEmails: userHistorical?.canonical_emails,
  });

  // 1. Check if ANY of this user's signals (live or historical) was already used by a DIFFERENT account
  for (const { key, label } of candidateKeys) {
    const existing = freeClaims[key];
    if (existing && existing.user_id !== userId) {
      freeSpinBlockedReason =
        "Hệ thống phát hiện địa chỉ IP hoặc thiết bị này đã nhận lượt quay miễn phí ở tài khoản khác. Mỗi IP/thiết bị chỉ được nhận lượt miễn phí 01 lần.";
      matchedSignalLabel = `${label} (${key})`;
      break;
    }
  }

  // 2. Check automated bot / disposable email risk score
  const fraud = evaluateFraudRisk({ req, email, fp });
  if (!freeSpinBlockedReason && fraud.blockAllReward) {
    freeSpinBlockedReason =
      "Tài khoản không đủ điều kiện nhận lượt quay miễn phí do hệ thống chống gian lận phát hiện bất thường (email tạm / trình duyệt tự động).";
    matchedSignalLabel = fraud.flags.join(", ");
  }

  if (freeSpinBlockedReason && logBlocked && freeSpinsUsed === 0) {
    await appendBlockedAttempt({
      site_slug: siteSlug,
      user_id: userId,
      email: email.trim().toLowerCase(),
      reason: freeSpinBlockedReason,
      matched_signal: matchedSignalLabel ?? "",
      ip,
      device_id: deviceId,
      fp_hash: fpHash,
      risk_score: fraud.riskScore,
      flags: fraud.flags,
    });
  }

  const freeSpinsTotal = freeSpinBlockedReason ? 0 : config.default_free_spins_per_account;
  const freeSpinsRemaining = Math.max(0, freeSpinsTotal - freeSpinsUsed);
  const purchaseSpinsRemaining = Math.max(0, purchaseSpinsTotal - purchaseSpinsUsed);

  return {
    freeSpinsTotal,
    freeSpinsUsed,
    freeSpinsRemaining,
    purchaseSpinsTotal,
    purchaseSpinsUsed,
    purchaseSpinsRemaining,
    totalSpinsRemaining: freeSpinsRemaining + purchaseSpinsRemaining,
    freeSpinBlockedReason,
    matchedSignalLabel,
    mySpins: mySpins.slice(0, 30),
    ip,
    deviceId,
    fpHash,
  };
}

function secureRandomFloat(): number {
  const buf = randomBytes(4);
  const uint = buf.readUInt32BE(0);
  return uint / 0x100000000;
}

function pickWeightedPrize(
  activePrizes: LuckyWheelPrize[],
  spinSource: LuckyWheelSpinSource,
  claimedCountByPrize: Map<string, number>,
): { prize: LuckyWheelPrize; index: number } {
  const eligible = activePrizes
    .map((prize, index) => {
      const claimed = claimedCountByPrize.get(prize.id) ?? 0;
      const inStock = prize.max_quantity === null || claimed < prize.max_quantity;
      const rawWeight =
        spinSource === "purchase" ? prize.purchase_weight_percent : prize.free_weight_percent;
      const weight = inStock ? Math.max(0, Number(rawWeight) || 0) : 0;
      return { prize, index, weight };
    });

  const totalWeight = eligible.reduce((s, e) => s + e.weight, 0);
  if (totalWeight <= 0) {
    // Fallback to "none" prize or first active prize if all weights are 0 / out of stock
    const noneIdx = activePrizes.findIndex((p) => p.reward_type === "none");
    const idx = noneIdx !== -1 ? noneIdx : 0;
    return { prize: activePrizes[idx], index: idx };
  }

  let cursor = secureRandomFloat() * totalWeight;
  for (const item of eligible) {
    if (item.weight <= 0) continue;
    cursor -= item.weight;
    if (cursor <= 0) {
      return { prize: item.prize, index: item.index };
    }
  }

  const last = eligible.filter((e) => e.weight > 0).at(-1) ?? eligible[0];
  return { prize: last.prize, index: last.index };
}

async function createRewardCoupon(params: {
  siteSlug: string;
  discountType: "fixed" | "percent";
  discountValue: number;
}): Promise<string | null> {
  if (params.discountValue <= 0) return null;
  try {
    const coupons = await loadAllCoupons();
    let code = generateCouponCode();
    for (let i = 0; i < 12; i++) {
      if (!coupons.some((c) => c.site_slug === params.siteSlug && c.code === code)) break;
      code = generateCouponCode();
    }
    const created: CouponRecord = {
      id: crypto.randomUUID(),
      code,
      site_slug: params.siteSlug,
      discount_type: params.discountType,
      discount_value:
        params.discountType === "percent"
          ? Math.max(1, Math.min(100, Math.round(params.discountValue)))
          : Math.max(1000, Math.round(params.discountValue)),
      max_uses: 1,
      max_uses_per_user: 1,
      used_count: 0,
      user_uses: {},
      claimed_order_ids: [],
      is_active: true,
      created_at: new Date().toISOString(),
    };
    const { error } = await saveAllCoupons([created, ...coupons]);
    return error ? null : code;
  } catch {
    return null;
  }
}

export async function performLuckyWheelSpin(params: {
  req: Request;
  userId: string;
  email: string;
  fullName: string;
  siteSlug: string;
  fp?: RawClientFingerprint | null;
  preferredSource?: LuckyWheelSpinSource;
}): Promise<
  | {
      ok: true;
      spin: LuckyWheelSpinRecord;
      prize: LuckyWheelPrize;
      prizeIndex: number;
      state: UserWheelState;
    }
  | { ok: false; error: string; status: number }
> {
  const config = await getLuckyWheelConfig();
  if (!isLuckyWheelEnabledForSite(config, params.siteSlug)) {
    return { ok: false, error: "Vòng quay may mắn hiện đang tắt trên website này.", status: 403 };
  }

  const activePrizes = config.prizes.filter((p) => p.is_active);
  if (activePrizes.length < 2) {
    return { ok: false, error: "Vòng quay chưa có đủ giải thưởng hoạt động.", status: 400 };
  }

  const state = await evaluateUserWheelState({
    req: params.req,
    userId: params.userId,
    email: params.email,
    siteSlug: params.siteSlug,
    fp: params.fp,
    config,
    logBlocked: true,
  });

  let spinSource: LuckyWheelSpinSource | null = null;
  if (params.preferredSource === "purchase" && state.purchaseSpinsRemaining > 0) {
    spinSource = "purchase";
  } else if (params.preferredSource === "free" && state.freeSpinsRemaining > 0) {
    spinSource = "free";
  } else if (state.purchaseSpinsRemaining > 0) {
    spinSource = "purchase";
  } else if (state.freeSpinsRemaining > 0) {
    spinSource = "free";
  }

  if (!spinSource) {
    if (state.freeSpinBlockedReason) {
      return { ok: false, error: state.freeSpinBlockedReason, status: 403 };
    }
    return {
      ok: false,
      error: "Bạn đã hết lượt quay. Mua đơn hàng từ 01/01/2027 để nhận thêm +1 lượt quay ưu tiên!",
      status: 400,
    };
  }

  const allSpins = await loadAllLuckyWheelSpins();
  const claimedCountByPrize = new Map<string, number>();
  for (const s of allSpins) {
    claimedCountByPrize.set(s.prize_id, (claimedCountByPrize.get(s.prize_id) ?? 0) + 1);
  }

  const { prize, index: prizeIndex } = pickWeightedPrize(activePrizes, spinSource, claimedCountByPrize);

  let couponCode: string | null = null;
  if (prize.reward_type === "voucher_fixed" || prize.reward_type === "voucher_percent") {
    couponCode = await createRewardCoupon({
      siteSlug: params.siteSlug,
      discountType: prize.reward_type === "voucher_percent" ? "percent" : "fixed",
      discountValue: prize.reward_value,
    });
  }

  const spinRecord: LuckyWheelSpinRecord = {
    id: crypto.randomUUID(),
    site_slug: params.siteSlug,
    user_id: params.userId,
    email: params.email.trim().toLowerCase(),
    full_name: params.fullName.trim() || params.email,
    spin_source: spinSource,
    prize_id: prize.id,
    prize_name: prize.name,
    prize_short_label: prize.short_label,
    prize_tier: prize.tier,
    reward_type: prize.reward_type,
    reward_value: prize.reward_value,
    coupon_code: couponCode,
    ip: state.ip,
    device_id: state.deviceId,
    fp_hash: state.fpHash,
    created_at: new Date().toISOString(),
  };

  // Persist spin record
  const nextSpins = [spinRecord, ...allSpins].slice(0, 2000);
  const { error: saveErr } = await writeSetting(SPINS_KEY, nextSpins);
  if (saveErr) {
    return { ok: false, error: "Không thể lưu kết quả vòng quay. Vui lòng thử lại.", status: 500 };
  }

  // If this was a free spin, permanently lock IP + device_id + fp_hash + canonical email + historical signals to this user
  if (spinSource === "free") {
    const [freeClaims, signalsMap] = await Promise.all([
      readSetting<Record<string, FreeClaimEntry>>(FREE_CLAIMS_KEY, {}),
      loadUserSignalsMap(),
    ]);
    const canonEmail = canonicalizeEmail(params.email);
    const userHist = signalsMap[`uid:${params.userId}`] ?? signalsMap[`email:${canonEmail}`];
    const keys = buildIdentitySignalKeys({
      ip: state.ip,
      deviceId: state.deviceId,
      fpHash: state.fpHash,
      canonicalEmail: canonEmail,
      historicalIps: userHist?.ips,
      historicalDevices: userHist?.devices,
      historicalFps: userHist?.fps,
      historicalEmails: userHist?.canonical_emails,
    });
    const entry: FreeClaimEntry = {
      user_id: params.userId,
      email: params.email.trim().toLowerCase(),
      claimed_at: spinRecord.created_at,
    };
    for (const { key } of keys) {
      if (!freeClaims[key]) {
        freeClaims[key] = entry;
      }
    }
    await writeSetting(FREE_CLAIMS_KEY, freeClaims);
  }

  const nextState: UserWheelState = {
    ...state,
    freeSpinsUsed: spinSource === "free" ? state.freeSpinsUsed + 1 : state.freeSpinsUsed,
    freeSpinsRemaining:
      spinSource === "free" ? Math.max(0, state.freeSpinsRemaining - 1) : state.freeSpinsRemaining,
    purchaseSpinsUsed: spinSource === "purchase" ? state.purchaseSpinsUsed + 1 : state.purchaseSpinsUsed,
    purchaseSpinsRemaining:
      spinSource === "purchase"
        ? Math.max(0, state.purchaseSpinsRemaining - 1)
        : state.purchaseSpinsRemaining,
    totalSpinsRemaining: Math.max(0, state.totalSpinsRemaining - 1),
    mySpins: [spinRecord, ...state.mySpins].slice(0, 30),
  };

  return {
    ok: true,
    spin: spinRecord,
    prize,
    prizeIndex,
    state: nextState,
  };
}
