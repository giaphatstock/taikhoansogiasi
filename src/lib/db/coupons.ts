import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  COUPONS_SETTINGS_KEY,
  COUPON_PENDING_KEY,
  getUserUsageKeys,
  type CouponRecord,
  type PendingCouponClaim,
} from "@/lib/coupons";

export async function loadAllCoupons(): Promise<CouponRecord[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", COUPONS_SETTINGS_KEY)
    .maybeSingle();

  if (!Array.isArray(data?.value)) return [];
  return data.value as CouponRecord[];
}

export async function saveAllCoupons(coupons: CouponRecord[]): Promise<{ error: string | null }> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: COUPONS_SETTINGS_KEY, value: coupons });
  return { error: error ? error.message : null };
}

async function loadPendingClaims(): Promise<Record<string, PendingCouponClaim>> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", COUPON_PENDING_KEY)
    .maybeSingle();

  if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) return {};
  return data.value as Record<string, PendingCouponClaim>;
}

async function savePendingClaims(map: Record<string, PendingCouponClaim>): Promise<void> {
  const admin = createAdminClient();
  await admin.from("app_settings").upsert({ key: COUPON_PENDING_KEY, value: map });
}

/**
 * Attaches a coupon claim to a newly created order.
 * Does NOT decrement coupon uses yet — uses are only deducted once payment completes.
 */
export async function attachPendingCouponToOrder(orderId: string, claim: PendingCouponClaim): Promise<void> {
  const pending = await loadPendingClaims();
  pending[orderId] = claim;
  await savePendingClaims(pending);
}

/**
 * Idempotently records coupon redemption once an order is paid or completed:
 * increments coupon.used_count and marks the account/email as having used it +1 time.
 */
export async function recordCouponRedemption(orderId: string): Promise<boolean> {
  if (!orderId) return false;
  const pending = await loadPendingClaims();
  const claim = pending[orderId];
  if (!claim) return false;

  const coupons = await loadAllCoupons();
  let changed = false;

  const nextCoupons = coupons.map((c) => {
    if (c.id !== claim.couponId) return c;
    const claimed = Array.isArray(c.claimed_order_ids) ? c.claimed_order_ids : [];
    if (claimed.includes(orderId)) return c;

    const nextUserUses: Record<string, number> = { ...(c.user_uses ?? {}) };
    for (const k of getUserUsageKeys(claim.userId, claim.email)) {
      nextUserUses[k] = (Number(nextUserUses[k]) || 0) + 1;
    }

    changed = true;
    return {
      ...c,
      used_count: (Number(c.used_count) || 0) + 1,
      user_uses: nextUserUses,
      claimed_order_ids: [...claimed.slice(-500), orderId],
    };
  });

  if (changed) {
    await saveAllCoupons(nextCoupons);
  }

  delete pending[orderId];
  await savePendingClaims(pending);
  return changed;
}
