export interface AffiliateConfig {
  enabled: boolean;
  /** Fixed VND reward for the referred customer's 1st paid order (default: 20,000đ) */
  first_order_bonus: number;
  /** Percentage commission on the referred customer's 2nd+ paid orders (default: 10%) */
  repeat_order_percent: number;
  /** Minimum VND required to submit a withdrawal request (default: 20,000đ) */
  min_payout: number;
}

export const DEFAULT_AFFILIATE_CONFIG: AffiliateConfig = {
  enabled: true,
  first_order_bonus: 20000,
  repeat_order_percent: 10,
  min_payout: 20000,
};

export interface AffiliateProfile {
  site_slug: string;
  user_id: string;
  email: string;
  full_name: string;
  /** 6-char referral code, e.g. RF7K9P */
  code: string;
  created_at: string;
}

export interface AffiliateEarning {
  id: string;
  site_slug: string;
  referrer_user_id: string;
  referrer_code: string;
  order_id: string;
  ticket_code: string;
  buyer_email: string;
  buyer_order_number: number; // 1 = first order, 2+ = repeat order
  order_amount: number;
  reward_amount: number;
  reward_label: string;
  created_at: string;
}

export interface AffiliatePayout {
  id: string;
  request_code: string;
  site_slug: string;
  user_id: string;
  email: string;
  full_name: string;
  amount: number;
  bank_name: string;
  account_no: string;
  account_name: string;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  processed_at: string | null;
}

export interface PendingReferralClaim {
  site_slug: string;
  referrer_user_id: string;
  referrer_code: string;
  order_id: string;
  ticket_code: string;
  buyer_user_id: string | null;
  buyer_email: string;
  order_amount: number;
  created_at: string;
}

export const REFERRAL_CODE_RE = /^[A-Z0-9]{5,8}$/;

const ALPHANUM = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateReferralCode(): string {
  let out = "RF";
  for (let i = 0; i < 4; i++) {
    out += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)];
  }
  return out;
}

export function normalizeReferralCode(raw: string | null | undefined): string {
  return (raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateAffiliatePayoutCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  return `AF-${y}${m}${d}-${rand}`;
}
