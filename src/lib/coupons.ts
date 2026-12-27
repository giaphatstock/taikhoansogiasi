export type CouponDiscountType = "fixed" | "percent";

export interface CouponRecord {
  id: string;
  code: string;
  /** "main" for taikhoansogiasi, or partner slug (e.g. "duybeostore") */
  site_slug: string;
  discount_type: CouponDiscountType;
  discount_value: number;
  max_uses: number;
  max_uses_per_user: number;
  used_count: number;
  user_uses: Record<string, number>;
  /** Order IDs already counted so redemption is strictly idempotent */
  claimed_order_ids?: string[];
  is_active: boolean;
  created_at: string;
}

export interface PendingCouponClaim {
  couponId: string;
  code: string;
  site_slug: string;
  userId: string | null;
  email: string;
  discount_amount: number;
  created_at: string;
}

export const COUPON_CODE_RE = /^[A-Z0-9]{5}$/;
export const COUPONS_SETTINGS_KEY = "coupons_v1";
export const COUPON_PENDING_KEY = "coupon_pending_orders_v1";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";

/** Generates a 5-character alphanumeric code guaranteed to contain both letters and digits. */
export function generateCouponCode(): string {
  const chars = [
    LETTERS[Math.floor(Math.random() * LETTERS.length)],
    LETTERS[Math.floor(Math.random() * LETTERS.length)],
    LETTERS[Math.floor(Math.random() * LETTERS.length)],
    DIGITS[Math.floor(Math.random() * DIGITS.length)],
    DIGITS[Math.floor(Math.random() * DIGITS.length)],
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function normalizeCouponCode(raw: string | null | undefined): string {
  return (raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function getActiveSiteSlug(): string {
  return (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase() || "main";
}

export interface DiscountCalcResult {
  rawDiscount: number;
  appliedDiscount: number;
  cappedByBasePrice: boolean;
  finalTotal: number;
}

/**
 * Calculates discount for an order:
 * - On main site (partnerSlug === "main"): can discount freely down to 0 VND.
 * - On partner site (e.g. "duybeostore"): discount is capped at (sellingTotal - baseTotal)
 *   so final price NEVER drops below the wholesale base price.
 */
export function calculateCouponDiscount(params: {
  coupon: Pick<CouponRecord, "discount_type" | "discount_value">;
  sellingTotal: number;
  baseTotal: number;
  isPartnerSite: boolean;
}): DiscountCalcResult {
  const { coupon, sellingTotal, baseTotal, isPartnerSite } = params;
  const safeSelling = Math.max(0, Math.round(sellingTotal));
  const safeBase = Math.max(0, Math.round(baseTotal));

  const rawDiscount =
    coupon.discount_type === "percent"
      ? Math.round((safeSelling * Math.max(0, Math.min(100, coupon.discount_value))) / 100)
      : Math.max(0, Math.round(coupon.discount_value));

  const maxAllowed = isPartnerSite ? Math.max(0, safeSelling - safeBase) : safeSelling;
  const appliedDiscount = Math.min(rawDiscount, maxAllowed);
  const cappedByBasePrice = isPartnerSite && rawDiscount > maxAllowed;
  const finalTotal = Math.max(0, safeSelling - appliedDiscount);

  return { rawDiscount, appliedDiscount, cappedByBasePrice, finalTotal };
}

export function getUserUsageKeys(userId: string | null, email: string | null): string[] {
  const keys: string[] = [];
  if (userId) keys.push(`uid:${userId}`);
  const cleanEmail = (email ?? "").trim().toLowerCase();
  if (cleanEmail) keys.push(`email:${cleanEmail}`);
  return keys;
}

export function getUserUsedCount(coupon: CouponRecord, userId: string | null, email: string | null): number {
  const keys = getUserUsageKeys(userId, email);
  let maxCount = 0;
  for (const k of keys) {
    const count = Number(coupon.user_uses?.[k]) || 0;
    if (count > maxCount) maxCount = count;
  }
  return maxCount;
}
