export type LuckyWheelPrizeTier = "none" | "low" | "medium" | "high" | "jackpot";
export type LuckyWheelRewardType = "voucher_fixed" | "voucher_percent" | "gift" | "none";
export type LuckyWheelSpinSource = "free" | "purchase";

export interface LuckyWheelPrize {
  id: string;
  name: string;
  short_label: string;
  description: string;
  color: string;
  tier: LuckyWheelPrizeTier;
  reward_type: LuckyWheelRewardType;
  reward_value: number;
  /** Probability weight (%) when spinning with a free / opening spin */
  free_weight_percent: number;
  /** Probability weight (%) when spinning with a purchase-earned spin */
  purchase_weight_percent: number;
  /** Optional stock limit; null means unlimited */
  max_quantity: number | null;
  is_active: boolean;
}

export interface LuckyWheelConfig {
  enabled: boolean;
  auto_popup: boolean;
  /** Site slugs where the wheel is displayed, e.g. ["main", "duybeostore"] */
  enabled_sites: string[];
  title: string;
  subtitle: string;
  /** Default free spins granted per unique account (including newly registered ones) */
  default_free_spins_per_account: number;
  /** Grant extra spins on paid orders starting from purchase_spin_start_date */
  purchase_spin_enabled: boolean;
  /** ISO timestamp (default 2027-01-01T00:00:00+07:00) */
  purchase_spin_start_date: string;
  /** Number of spins awarded per paid order */
  spins_per_paid_order: number;
  /** Clickable anchor text embedded inside the notice line */
  terms_link_text: string;
  /** Full transparent terms shown when user clicks the embedded link */
  terms_content: string;
  prizes: LuckyWheelPrize[];
  updated_at: string;
}

export interface LuckyWheelSpinRecord {
  id: string;
  site_slug: string;
  user_id: string;
  email: string;
  full_name: string;
  spin_source: LuckyWheelSpinSource;
  prize_id: string;
  prize_name: string;
  prize_short_label: string;
  prize_tier: LuckyWheelPrizeTier;
  reward_type: LuckyWheelRewardType;
  reward_value: number;
  coupon_code: string | null;
  ip: string | null;
  device_id: string | null;
  fp_hash: string | null;
  created_at: string;
}

export interface LuckyWheelBlockedAttempt {
  id: string;
  site_slug: string;
  user_id: string | null;
  email: string;
  reason: string;
  matched_signal: string;
  ip: string | null;
  device_id: string | null;
  fp_hash: string | null;
  risk_score: number;
  flags: string[];
  created_at: string;
}

export interface LuckyWheelPublicPrize {
  id: string;
  name: string;
  short_label: string;
  description: string;
  color: string;
  tier: LuckyWheelPrizeTier;
  reward_type: LuckyWheelRewardType;
  reward_value: number;
}

export const DEFAULT_PURCHASE_SPIN_START_DATE = "2027-01-01T00:00:00+07:00";

export const DEFAULT_LUCKY_WHEEL_TERMS = [
  "1. Lượt quay miễn phí (lượt mở đầu):",
  "• Mỗi tài khoản hợp lệ (bao gồm tài khoản đăng ký mới) được tặng mặc định 01 lượt quay miễn phí.",
  "• Lưu ý minh bạch về tỉ lệ: Lượt quay miễn phí / lượt mở đầu có tỉ lệ trúng các phần quà giá trị cao thấp hơn đáng kể so với lượt quay nhận được từ việc mua hàng.",
  "",
  "2. Lượt quay ưu tiên từ mua hàng (áp dụng từ 01/01/2027):",
  "• Kể từ 00:00 ngày 01/01/2027, mỗi đơn hàng thanh toán thành công trên hệ thống sẽ được cộng tự động +01 lượt quay ưu tiên.",
  "• Lượt quay từ mua hàng có tỉ lệ trúng quà tặng và voucher giá trị cao hơn hẳn so với lượt quay miễn phí.",
  "",
  "3. Chính sách chống gian lận (Anti-Fraud):",
  "• Hệ thống tự động kiểm tra địa chỉ IP, mã thiết bị, dấu vân tay trình duyệt (Canvas/WebGL/Audio) và email chuẩn hóa.",
  "• Mỗi IP / thiết bị chỉ được nhận lượt quay miễn phí cho 01 tài khoản duy nhất. Nếu hệ thống phát hiện tạo nhiều tài khoản để quay, các tài khoản sau sẽ tự động không có lượt miễn phí và phần thưởng gian lận (nếu có) sẽ bị hủy.",
  "",
  "4. Cách nhận và sử dụng phần thưởng:",
  "• Phần thưởng là Voucher giảm giá sẽ được cấp mã 5 ký tự dùng ngay tại bước thanh toán (mỗi mã dùng 01 lần).",
  "• Phần thưởng là Tài khoản / Quà tặng đặc biệt: vui lòng chụp màn hình kết quả kèm mã lượt quay và nhắn Zalo CSKH để được trao quà trong vòng 24h.",
].join("\n");

export const DEFAULT_LUCKY_WHEEL_PRIZES: LuckyWheelPrize[] = [
  {
    id: "prize-luck",
    name: "Chúc bạn may mắn lần sau",
    short_label: "May mắn lần sau",
    description: "Tiếc quá! Mua đơn hàng bất kỳ từ 01/01/2027 để nhận thêm lượt quay VIP với tỉ lệ trúng quà cao hơn nhé.",
    color: "#64748b",
    tier: "none",
    reward_type: "none",
    reward_value: 0,
    free_weight_percent: 45,
    purchase_weight_percent: 5,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-v5k",
    name: "Voucher giảm 5.000đ",
    short_label: "Giảm 5K",
    description: "Mã giảm giá 5.000đ áp dụng cho đơn hàng tiếp theo.",
    color: "#6366f1",
    tier: "low",
    reward_type: "voucher_fixed",
    reward_value: 5000,
    free_weight_percent: 35,
    purchase_weight_percent: 20,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-v10k",
    name: "Voucher giảm 10.000đ",
    short_label: "Giảm 10K",
    description: "Mã giảm giá 10.000đ áp dụng ngay khi thanh toán.",
    color: "#0ea5e9",
    tier: "low",
    reward_type: "voucher_fixed",
    reward_value: 10000,
    free_weight_percent: 14,
    purchase_weight_percent: 28,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-v20k",
    name: "Voucher giảm 20.000đ",
    short_label: "Giảm 20K",
    description: "Mã giảm giá 20.000đ dùng cho đơn hàng bất kỳ.",
    color: "#8b5cf6",
    tier: "medium",
    reward_type: "voucher_fixed",
    reward_value: 20000,
    free_weight_percent: 4,
    purchase_weight_percent: 22,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-p10",
    name: "Voucher giảm 10% đơn hàng",
    short_label: "Giảm 10%",
    description: "Giảm ngay 10% giá trị đơn hàng tiếp theo.",
    color: "#14b8a6",
    tier: "medium",
    reward_type: "voucher_percent",
    reward_value: 10,
    free_weight_percent: 1.4,
    purchase_weight_percent: 14,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-v50k",
    name: "Voucher giảm 50.000đ",
    short_label: "Giảm 50K",
    description: "Quà giá trị cao! Mã giảm trực tiếp 50.000đ cho đơn hàng của bạn.",
    color: "#f59e0b",
    tier: "high",
    reward_type: "voucher_fixed",
    reward_value: 50000,
    free_weight_percent: 0.4,
    purchase_weight_percent: 7,
    max_quantity: null,
    is_active: true,
  },
  {
    id: "prize-spotify",
    name: "Tài khoản Spotify 1 Tháng",
    short_label: "Spotify 1T",
    description: "Nhắn Zalo CSKH kèm mã trúng thưởng để nhận tài khoản Spotify Premium 1 tháng miễn phí.",
    color: "#10b981",
    tier: "high",
    reward_type: "gift",
    reward_value: 0,
    free_weight_percent: 0.15,
    purchase_weight_percent: 3,
    max_quantity: 50,
    is_active: true,
  },
  {
    id: "prize-jackpot",
    name: "Giải Đặc Biệt: ChatGPT Plus 1 Tháng",
    short_label: "ChatGPT Plus",
    description: "Chúc mừng Jackpot! Nhắn Zalo CSKH kèm mã trúng thưởng để nhận tài khoản ChatGPT Plus 1 tháng.",
    color: "#f43f5e",
    tier: "jackpot",
    reward_type: "gift",
    reward_value: 0,
    free_weight_percent: 0.05,
    purchase_weight_percent: 1,
    max_quantity: 20,
    is_active: true,
  },
];

export const DEFAULT_LUCKY_WHEEL_CONFIG: LuckyWheelConfig = {
  enabled: true,
  auto_popup: true,
  enabled_sites: ["main", "duybeostore"],
  title: "Vòng Quay May Mắn",
  subtitle: "Quay ngay nhận Voucher giảm giá & Tài khoản bản quyền siêu hời!",
  default_free_spins_per_account: 1,
  purchase_spin_enabled: true,
  purchase_spin_start_date: DEFAULT_PURCHASE_SPIN_START_DATE,
  spins_per_paid_order: 1,
  terms_link_text: "Điều khoản & Thể lệ Vòng quay may mắn",
  terms_content: DEFAULT_LUCKY_WHEEL_TERMS,
  prizes: DEFAULT_LUCKY_WHEEL_PRIZES,
  updated_at: "default-v1",
};

export function toPublicPrizes(prizes: LuckyWheelPrize[]): LuckyWheelPublicPrize[] {
  return prizes
    .filter((p) => p.is_active)
    .map((p) => ({
      id: p.id,
      name: p.name,
      short_label: p.short_label,
      description: p.description,
      color: p.color,
      tier: p.tier,
      reward_type: p.reward_type,
      reward_value: p.reward_value,
    }));
}

export function sanitizePrize(raw: Partial<LuckyWheelPrize>, idx: number): LuckyWheelPrize {
  const tier =
    raw.tier === "none" ||
    raw.tier === "low" ||
    raw.tier === "medium" ||
    raw.tier === "high" ||
    raw.tier === "jackpot"
      ? raw.tier
      : "low";
  const rewardType =
    raw.reward_type === "voucher_fixed" ||
    raw.reward_type === "voucher_percent" ||
    raw.reward_type === "gift" ||
    raw.reward_type === "none"
      ? raw.reward_type
      : "none";

  const maxQtyRaw = raw.max_quantity;
  const max_quantity =
    maxQtyRaw === null || maxQtyRaw === undefined || (typeof maxQtyRaw === "string" && maxQtyRaw === "")
      ? null
      : Math.max(0, Math.floor(Number(maxQtyRaw) || 0));

  return {
    id: (raw.id ?? "").trim() || `prize-${idx + 1}-${Date.now()}`,
    name: (raw.name ?? "").trim() || `Giải thưởng ${idx + 1}`,
    short_label: (raw.short_label ?? "").trim() || ((raw.name ?? "").trim().slice(0, 16) || `Quà #${idx + 1}`),
    description: (raw.description ?? "").trim(),
    color: /^#[0-9a-fA-F]{6}$/.test((raw.color ?? "").trim()) ? (raw.color ?? "").trim() : "#4338ca",
    tier,
    reward_type: rewardType,
    reward_value: Math.max(0, Math.round(Number(raw.reward_value) || 0)),
    free_weight_percent: Math.max(0, Math.min(100, Number(raw.free_weight_percent) || 0)),
    purchase_weight_percent: Math.max(0, Math.min(100, Number(raw.purchase_weight_percent) || 0)),
    max_quantity,
    is_active: raw.is_active !== false,
  };
}

export function normalizeLuckyWheelConfig(raw: Partial<LuckyWheelConfig> | null | undefined): LuckyWheelConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_LUCKY_WHEEL_CONFIG;
  const enabledSites = Array.isArray(raw.enabled_sites)
    ? Array.from(new Set(raw.enabled_sites.map((s) => String(s).trim().toLowerCase()).filter(Boolean)))
    : DEFAULT_LUCKY_WHEEL_CONFIG.enabled_sites;

  const prizes =
    Array.isArray(raw.prizes) && raw.prizes.length > 0
      ? raw.prizes.map((p, idx) => sanitizePrize(p, idx))
      : DEFAULT_LUCKY_WHEEL_PRIZES;

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_LUCKY_WHEEL_CONFIG.enabled,
    auto_popup: raw.auto_popup !== undefined ? Boolean(raw.auto_popup) : DEFAULT_LUCKY_WHEEL_CONFIG.auto_popup,
    enabled_sites: enabledSites,
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : DEFAULT_LUCKY_WHEEL_CONFIG.title,
    subtitle:
      typeof raw.subtitle === "string" && raw.subtitle.trim()
        ? raw.subtitle.trim()
        : DEFAULT_LUCKY_WHEEL_CONFIG.subtitle,
    default_free_spins_per_account: Math.max(
      0,
      Math.min(50, Math.floor(Number(raw.default_free_spins_per_account ?? 1) || 0)),
    ),
    purchase_spin_enabled:
      raw.purchase_spin_enabled !== undefined
        ? Boolean(raw.purchase_spin_enabled)
        : DEFAULT_LUCKY_WHEEL_CONFIG.purchase_spin_enabled,
    purchase_spin_start_date:
      typeof raw.purchase_spin_start_date === "string" && !Number.isNaN(Date.parse(raw.purchase_spin_start_date))
        ? raw.purchase_spin_start_date
        : DEFAULT_PURCHASE_SPIN_START_DATE,
    spins_per_paid_order: Math.max(
      0,
      Math.min(20, Math.floor(Number(raw.spins_per_paid_order ?? 1) || 0)),
    ),
    terms_link_text:
      typeof raw.terms_link_text === "string" && raw.terms_link_text.trim()
        ? raw.terms_link_text.trim()
        : DEFAULT_LUCKY_WHEEL_CONFIG.terms_link_text,
    terms_content:
      typeof raw.terms_content === "string" && raw.terms_content.trim()
        ? raw.terms_content.trim()
        : DEFAULT_LUCKY_WHEEL_TERMS,
    prizes,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : "default-v1",
  };
}
