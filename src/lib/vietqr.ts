export interface VietQRConfig {
  bank_id: string;
  account_no: string;
  account_name: string;
}

export const DEFAULT_VIETQR: VietQRConfig = {
  bank_id: "MB",
  account_no: "0000000000",
  account_name: "HE THONG TAI KHOAN SO GIA SI",
};

export interface CompanyConfig {
  name: string;
  zalo: string;
  zalo_url: string;
  address?: string;
  website?: string;
}

export const DEFAULT_COMPANY: CompanyConfig = {
  name: "HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ",
  zalo: "0764894250",
  zalo_url: "https://zalo.me/0764894250",
  address: "",
  website: "https://taikhoansogiasi.vercel.app",
};

export function buildVietQRUrl(config: VietQRConfig, amount: number, addInfo: string): string {
  const bank = encodeURIComponent(config.bank_id || DEFAULT_VIETQR.bank_id);
  const acc = encodeURIComponent(config.account_no || DEFAULT_VIETQR.account_no);
  const params = new URLSearchParams({
    amount: String(Math.round(amount)),
    addInfo,
    accountName: config.account_name || DEFAULT_VIETQR.account_name,
  });
  return `https://img.vietqr.io/image/${bank}-${acc}-compact2.png?${params.toString()}`;
}

export function generateCode(prefix: "TK" | "BG" | "BGQC"): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  return `${prefix}-${y}${m}${d}-${rand}`;
}
