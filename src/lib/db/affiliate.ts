import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_AFFILIATE_CONFIG,
  generateReferralCode,
  normalizePhoneDigits,
  type AffiliateConfig,
  type AffiliateEarning,
  type AffiliatePayout,
  type AffiliateProfile,
  type PendingReferralClaim,
} from "@/lib/affiliate";
import {
  canonicalizeEmail,
  hasSignalOverlap,
  loadUserSignalsMap,
  recordUserSignals,
} from "@/lib/anti-fraud";

const CONFIG_KEY = "affiliate_config_v1";
const PROFILES_KEY = "affiliate_profiles_v1";
const EARNINGS_KEY = "affiliate_earnings_v1";
const PAYOUTS_KEY = "affiliate_payouts_v1";
const PENDING_KEY = "affiliate_pending_v1";
/** Maps `${site_slug}::${buyerKey}` -> { referrer_user_id, referrer_code, paid_orders } */
const BINDINGS_KEY = "affiliate_bindings_v1";

interface BuyerReferralBinding {
  referrer_user_id: string;
  referrer_code: string;
  paid_orders: number;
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

export async function getAffiliateConfig(siteSlug: string): Promise<AffiliateConfig> {
  const map = await readSetting<Record<string, Partial<AffiliateConfig>>>(CONFIG_KEY, {});
  const raw = map[siteSlug];
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_AFFILIATE_CONFIG.enabled,
    first_order_bonus: Math.max(
      0,
      Math.round(Number(raw?.first_order_bonus ?? DEFAULT_AFFILIATE_CONFIG.first_order_bonus) || 0),
    ),
    repeat_order_percent: Math.max(
      0,
      Math.min(50, Number(raw?.repeat_order_percent ?? DEFAULT_AFFILIATE_CONFIG.repeat_order_percent) || 0),
    ),
    min_payout: Math.max(
      10000,
      Math.round(Number(raw?.min_payout ?? DEFAULT_AFFILIATE_CONFIG.min_payout) || DEFAULT_AFFILIATE_CONFIG.min_payout),
    ),
    notice_enabled:
      raw?.notice_enabled !== undefined ? Boolean(raw.notice_enabled) : DEFAULT_AFFILIATE_CONFIG.notice_enabled,
    notice_title:
      typeof raw?.notice_title === "string" && raw.notice_title.trim()
        ? raw.notice_title.trim()
        : DEFAULT_AFFILIATE_CONFIG.notice_title,
    notice_body:
      typeof raw?.notice_body === "string" && raw.notice_body.trim()
        ? raw.notice_body.trim()
        : DEFAULT_AFFILIATE_CONFIG.notice_body,
    notice_updated_at: raw?.notice_updated_at ?? "default-v1",
  };
}

export async function saveAffiliateConfig(
  siteSlug: string,
  next: AffiliateConfig,
): Promise<{ error: string | null }> {
  const map = await readSetting<Record<string, AffiliateConfig>>(CONFIG_KEY, {});
  map[siteSlug] = {
    enabled: Boolean(next.enabled),
    first_order_bonus: Math.max(0, Math.round(Number(next.first_order_bonus) || 0)),
    repeat_order_percent: Math.max(0, Math.min(50, Number(next.repeat_order_percent) || 0)),
    min_payout: Math.max(10000, Math.round(Number(next.min_payout) || 20000)),
    notice_enabled: Boolean(next.notice_enabled),
    notice_title: (next.notice_title ?? "").trim() || DEFAULT_AFFILIATE_CONFIG.notice_title,
    notice_body: (next.notice_body ?? "").trim() || DEFAULT_AFFILIATE_CONFIG.notice_body,
    notice_updated_at: new Date().toISOString(),
  };
  return writeSetting(CONFIG_KEY, map);
}

export async function loadAllAffiliateProfiles(): Promise<AffiliateProfile[]> {
  const arr = await readSetting<AffiliateProfile[]>(PROFILES_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function extractClientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || null;
}

function appendUnique(list: string[] | undefined, value: string | null | undefined, limit = 10): string[] {
  const clean = (value ?? "").trim();
  const next = new Set(list ?? []);
  if (clean) next.add(clean);
  return Array.from(next).slice(-limit);
}

export async function getOrCreateAffiliateProfile(params: {
  siteSlug: string;
  userId: string;
  email: string;
  fullName: string;
  ip?: string | null;
  deviceId?: string | null;
  fpHash?: string | null;
  phone?: string | null;
}): Promise<AffiliateProfile> {
  await recordUserSignals({
    userId: params.userId,
    email: params.email,
    ip: params.ip,
    deviceId: params.deviceId,
    fpHash: params.fpHash,
    phone: params.phone,
  }).catch(() => {});

  const profiles = await loadAllAffiliateProfiles();
  const idx = profiles.findIndex((p) => p.site_slug === params.siteSlug && p.user_id === params.userId);
  const cleanPhone = normalizePhoneDigits(params.phone);

  if (idx !== -1) {
    const existing = profiles[idx];
    const nextIps = appendUnique(existing.known_ips, params.ip);
    const nextDevices = appendUnique(existing.known_devices, params.deviceId);
    const nextFps = appendUnique(existing.known_fps, params.fpHash);
    const nextPhones = appendUnique(existing.known_phones, cleanPhone);
    const changed =
      nextIps.length !== (existing.known_ips?.length ?? 0) ||
      nextDevices.length !== (existing.known_devices?.length ?? 0) ||
      nextFps.length !== (existing.known_fps?.length ?? 0) ||
      nextPhones.length !== (existing.known_phones?.length ?? 0);

    if (changed) {
      const updated: AffiliateProfile = {
        ...existing,
        known_ips: nextIps,
        known_devices: nextDevices,
        known_fps: nextFps,
        known_phones: nextPhones,
      };
      const nextAll = [...profiles];
      nextAll[idx] = updated;
      await writeSetting(PROFILES_KEY, nextAll);
      return updated;
    }
    return existing;
  }

  let code = generateReferralCode();
  for (let i = 0; i < 10; i++) {
    if (!profiles.some((p) => p.site_slug === params.siteSlug && p.code === code)) break;
    code = generateReferralCode();
  }

  const created: AffiliateProfile = {
    site_slug: params.siteSlug,
    user_id: params.userId,
    email: params.email.trim().toLowerCase(),
    full_name: params.fullName.trim() || params.email,
    code,
    known_ips: appendUnique(undefined, params.ip),
    known_devices: appendUnique(undefined, params.deviceId),
    known_fps: appendUnique(undefined, params.fpHash),
    known_phones: appendUnique(undefined, cleanPhone),
    created_at: new Date().toISOString(),
  };

  await writeSetting(PROFILES_KEY, [created, ...profiles]);
  return created;
}

/**
 * Checks Rule 1: Self-referral / sockpuppet detection across live signals AND
 * historical registration/login signals (user_id, canonical Gmail, IP, device_id,
 * Canvas/WebGL/Audio/Font fp_hash, phone).
 */
export function isSelfReferralFraud(
  referrer: AffiliateProfile,
  buyer: {
    userId: string | null;
    email: string;
    ip?: string | null;
    deviceId?: string | null;
    fpHash?: string | null;
    phone?: string | null;
  },
  signalsMap?: Record<string, import("@/lib/anti-fraud").UserSignalRecord>,
): boolean {
  if (buyer.userId && referrer.user_id === buyer.userId) return true;
  if (buyer.email && canonicalizeEmail(referrer.email) === canonicalizeEmail(buyer.email)) return true;
  if (buyer.ip && (referrer.known_ips ?? []).includes(buyer.ip)) return true;
  if (buyer.deviceId && (referrer.known_devices ?? []).includes(buyer.deviceId)) return true;
  if (buyer.fpHash && (referrer.known_fps ?? []).includes(buyer.fpHash)) return true;
  const cleanPhone = normalizePhoneDigits(buyer.phone);
  if (cleanPhone && (referrer.known_phones ?? []).includes(cleanPhone)) return true;

  if (signalsMap) {
    const refSig = signalsMap[`uid:${referrer.user_id}`] ?? signalsMap[`email:${canonicalizeEmail(referrer.email)}`];
    const buyerSig =
      (buyer.userId ? signalsMap[`uid:${buyer.userId}`] : undefined) ??
      (buyer.email ? signalsMap[`email:${canonicalizeEmail(buyer.email)}`] : undefined);
    if (hasSignalOverlap(refSig, buyerSig, buyer)) return true;
  }

  return false;
}

export async function findAffiliateByCode(siteSlug: string, code: string): Promise<AffiliateProfile | null> {
  const profiles = await loadAllAffiliateProfiles();
  return profiles.find((p) => p.site_slug === siteSlug && p.code === code) ?? null;
}

export async function loadAllAffiliateEarnings(): Promise<AffiliateEarning[]> {
  const arr = await readSetting<AffiliateEarning[]>(EARNINGS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export async function loadAllAffiliatePayouts(): Promise<AffiliatePayout[]> {
  const arr = await readSetting<AffiliatePayout[]>(PAYOUTS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export async function saveAllAffiliatePayouts(payouts: AffiliatePayout[]): Promise<{ error: string | null }> {
  return writeSetting(PAYOUTS_KEY, payouts);
}

function buyerBindingKeys(
  siteSlug: string,
  userId: string | null,
  email: string,
  extra?: { phone?: string | null; ip?: string | null; deviceId?: string | null; fpHash?: string | null },
): string[] {
  const keys: string[] = [];
  if (userId) keys.push(`${siteSlug}::uid:${userId}`);
  const canonEmail = canonicalizeEmail(email);
  if (canonEmail) keys.push(`${siteSlug}::email:${canonEmail}`);
  const cleanPhone = normalizePhoneDigits(extra?.phone);
  if (cleanPhone) keys.push(`${siteSlug}::phone:${cleanPhone}`);
  if (extra?.ip) keys.push(`${siteSlug}::ip:${extra.ip}`);
  if (extra?.deviceId) keys.push(`${siteSlug}::did:${extra.deviceId}`);
  if (extra?.fpHash) keys.push(`${siteSlug}::fp:${extra.fpHash}`);
  return keys;
}

/**
 * Looks up whether this buyer already has a referrer bound on this site (from their 1st paid order).
 */
export async function findBuyerBinding(
  siteSlug: string,
  userId: string | null,
  email: string,
  extra?: { phone?: string | null; ip?: string | null; deviceId?: string | null; fpHash?: string | null },
): Promise<BuyerReferralBinding | null> {
  const map = await readSetting<Record<string, BuyerReferralBinding>>(BINDINGS_KEY, {});
  for (const k of buyerBindingKeys(siteSlug, userId, email, extra)) {
    if (map[k]) return map[k];
  }
  return null;
}

export async function attachPendingReferral(orderId: string, claim: PendingReferralClaim): Promise<void> {
  const map = await readSetting<Record<string, PendingReferralClaim>>(PENDING_KEY, {});
  map[orderId] = claim;
  await writeSetting(PENDING_KEY, map);
}

/**
 * Idempotently credits the referrer's affiliate balance once the referred order is paid/completed:
 * - Buyer's 1st paid referred order on this site -> fixed `first_order_bonus` (default 20,000đ)
 * - Buyer's 2nd+ paid referred order on this site -> `repeat_order_percent`% (default 10%) of order amount
 */
export async function recordAffiliateReward(orderId: string): Promise<boolean> {
  if (!orderId) return false;

  const pendingMap = await readSetting<Record<string, PendingReferralClaim>>(PENDING_KEY, {});
  const claim = pendingMap[orderId];
  if (!claim) return false;

  const [config, profiles, earnings, bindings, signalsMap] = await Promise.all([
    getAffiliateConfig(claim.site_slug),
    loadAllAffiliateProfiles(),
    loadAllAffiliateEarnings(),
    readSetting<Record<string, BuyerReferralBinding>>(BINDINGS_KEY, {}),
    loadUserSignalsMap(),
  ]);

  // Idempotency check: never double-credit the same order
  if (earnings.some((e) => e.order_id === orderId)) {
    delete pendingMap[orderId];
    await writeSetting(PENDING_KEY, pendingMap);
    return false;
  }

  if (!config.enabled) {
    delete pendingMap[orderId];
    await writeSetting(PENDING_KEY, pendingMap);
    return false;
  }

  // Rule 1: Self-referral / sockpuppet check (including registration & login signals) -> 0 reward
  const referrerProfile = profiles.find(
    (p) => p.site_slug === claim.site_slug && p.user_id === claim.referrer_user_id,
  );
  if (
    referrerProfile &&
    isSelfReferralFraud(
      referrerProfile,
      {
        userId: claim.buyer_user_id,
        email: claim.buyer_email,
        ip: claim.buyer_ip,
        deviceId: claim.buyer_device_id,
        fpHash: claim.buyer_fp_hash,
        phone: claim.buyer_phone,
      },
      signalsMap,
    )
  ) {
    delete pendingMap[orderId];
    await writeSetting(PENDING_KEY, pendingMap);
    return false;
  }

  // Rule 2: Check ALL identity keys (uid, canonical email, phone, IP, deviceId, Canvas/WebGL/Audio/Font fpHash).
  // If buyer creates a secondary account, priorPaidCount >= 1 -> ONLY repeat_order_percent%, NO first-order cash bonus.
  const keys = buyerBindingKeys(claim.site_slug, claim.buyer_user_id, claim.buyer_email, {
    phone: claim.buyer_phone,
    ip: claim.buyer_ip,
    deviceId: claim.buyer_device_id,
    fpHash: claim.buyer_fp_hash,
  });
  let priorPaidCount = 0;
  let matchedBySecondarySignal = false;
  const primaryKeys = new Set(buyerBindingKeys(claim.site_slug, claim.buyer_user_id, claim.buyer_email));

  for (const k of keys) {
    const b = bindings[k];
    if (b && b.paid_orders > priorPaidCount) {
      priorPaidCount = b.paid_orders;
      if (!primaryKeys.has(k)) matchedBySecondarySignal = true;
    }
  }

  const orderNumber = priorPaidCount + 1;
  const isFirstOrder = orderNumber === 1;
  const rewardAmount = isFirstOrder
    ? config.first_order_bonus
    : Math.round((Math.max(0, claim.order_amount) * config.repeat_order_percent) / 100);

  const rewardLabel = isFirstOrder
    ? `Đơn đầu tiên (+${config.first_order_bonus.toLocaleString("vi-VN")}đ)`
    : matchedBySecondarySignal
      ? `Tái sử dụng cùng nhóm tài khoản — áp dụng ${config.repeat_order_percent}%`
      : `Đơn thứ ${orderNumber} (${config.repeat_order_percent}%)`;

  if (rewardAmount > 0) {
    const entry: AffiliateEarning = {
      id: crypto.randomUUID(),
      site_slug: claim.site_slug,
      referrer_user_id: claim.referrer_user_id,
      referrer_code: claim.referrer_code,
      order_id: orderId,
      ticket_code: claim.ticket_code,
      buyer_email: claim.buyer_email,
      buyer_order_number: orderNumber,
      order_amount: claim.order_amount,
      reward_amount: rewardAmount,
      reward_label: rewardLabel,
      created_at: new Date().toISOString(),
    };
    await writeSetting(EARNINGS_KEY, [entry, ...earnings]);
  }

  // Persist buyer -> referrer binding so repeat orders (2nd+) automatically earn repeat_order_percent%
  const updatedBinding: BuyerReferralBinding = {
    referrer_user_id: claim.referrer_user_id,
    referrer_code: claim.referrer_code,
    paid_orders: orderNumber,
  };
  for (const k of keys) {
    bindings[k] = updatedBinding;
  }
  await writeSetting(BINDINGS_KEY, bindings);

  delete pendingMap[orderId];
  await writeSetting(PENDING_KEY, pendingMap);
  return rewardAmount > 0;
}

export function computeAffiliateBalance(
  userId: string,
  siteSlug: string,
  earnings: AffiliateEarning[],
  payouts: AffiliatePayout[],
) {
  const myEarnings = earnings.filter((e) => e.site_slug === siteSlug && e.referrer_user_id === userId);
  const myPayouts = payouts.filter((p) => p.site_slug === siteSlug && p.user_id === userId);

  const earned = myEarnings.reduce((s, e) => s + Number(e.reward_amount), 0);
  const pendingPayout = myPayouts
    .filter((p) => p.status === "pending")
    .reduce((s, p) => s + Number(p.amount), 0);
  const paidOut = myPayouts
    .filter((p) => p.status === "approved")
    .reduce((s, p) => s + Number(p.amount), 0);
  const available = Math.max(0, earned - pendingPayout - paidOut);

  return { earned, pendingPayout, paidOut, available, myEarnings, myPayouts };
}
