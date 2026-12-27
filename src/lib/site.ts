const envZalo = process.env.NEXT_PUBLIC_PARTNER_ZALO?.trim();
const envBrand = process.env.NEXT_PUBLIC_PARTNER_NAME?.trim();

export const SITE = {
  name: envBrand || "HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ",
  shortName: envBrand || "TK Số Giá Sỉ",
  zaloPhone: envZalo || "0764894250",
  zaloUrl: envZalo ? `https://zalo.me/${envZalo}` : "https://zalo.me/0764894250",
} as const;
