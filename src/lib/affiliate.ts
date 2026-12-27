export interface AffiliateConfig {
  enabled: boolean;
  /** Fixed VND reward for the referred customer's 1st paid order (default: 20,000đ) */
  first_order_bonus: number;
  /** Percentage commission on the referred customer's 2nd+ paid orders (default: 10%) */
  repeat_order_percent: number;
  /** Minimum VND required to submit a withdrawal request (default: 20,000đ) */
  min_payout: number;
  /** Whether to show the welcome Affiliate announcement popup when visitors enter the site */
  notice_enabled: boolean;
  notice_title: string;
  /** Supports dynamic tokens {{bonus}}, {{percent}}, {{brand}} so it always stays in sync */
  notice_body: string;
  notice_updated_at?: string;
}

export const DEFAULT_NOTICE_TITLE = "Thông Báo Chương Trình Tiếp Thị";
export const DEFAULT_NOTICE_BODY =
  "Giới thiệu người mua: đơn hàng đầu người được giới thiệu phát sinh bạn được thưởng ngay {{bonus}}, từ các đơn tiếp theo sẽ nhận được {{percent}} vào Hồ sơ → Affiliate.\n\nLưu ý: khi người mua nhập mã giới thiệu của bạn thì chương trình mới được tính ghi nhận. Không áp dụng hoa hồng cho hành vi tự tạo tài khoản mua hàng; trường hợp người mua tạo thêm tài khoản phụ để nhập lại mã sẽ chỉ tính thưởng {{percent}} (không thưởng tiền mặt đơn đầu).\n\nChúc bạn có trải nghiệm vui vẻ tại {{brand}}!";

export const DEFAULT_AFFILIATE_CONFIG: AffiliateConfig = {
  enabled: true,
  first_order_bonus: 20000,
  repeat_order_percent: 10,
  min_payout: 20000,
  notice_enabled: true,
  notice_title: DEFAULT_NOTICE_TITLE,
  notice_body: DEFAULT_NOTICE_BODY,
};

export function renderAffiliateNotice(
  template: string,
  params: { bonus: number; percent: number; brand: string },
): string {
  const formattedBonus = `${new Intl.NumberFormat("vi-VN").format(Math.round(params.bonus))}VNĐ`;
  const formattedPercent = `${params.percent}%`;
  return template
    .replace(/\{\{\s*bonus\s*\}\}/gi, formattedBonus)
    .replace(/\{\{\s*percent\s*\}\}/gi, formattedPercent)
    .replace(/\{\{\s*brand\s*\}\}/gi, params.brand);
}

export interface AffiliateProfile {
  site_slug: string;
  user_id: string;
  email: string;
  full_name: string;
  /** 6-char referral code, e.g. RF7K9P */
  code: string;
  /** Anti-fraud signals recorded when the referrer visits /affiliate or places orders */
  known_ips?: string[];
  known_devices?: string[];
  known_fps?: string[];
  known_phones?: string[];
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
  buyer_phone?: string | null;
  buyer_ip?: string | null;
  buyer_device_id?: string | null;
  buyer_fp_hash?: string | null;
  order_amount: number;
  created_at: string;
}

export function normalizePhoneDigits(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 9 ? digits : "";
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
