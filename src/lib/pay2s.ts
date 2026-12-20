import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_VIETQR, type VietQRConfig } from "@/lib/vietqr";

export interface Pay2SConfig {
  mode: "webhook" | "gateway";
  webhook_token: string;
  partner_code: string;
  access_key: string;
  secret_key: string;
}

export const DEFAULT_PAY2S: Pay2SConfig = {
  mode: "webhook",
  webhook_token: "",
  partner_code: "",
  access_key: "",
  secret_key: "",
};

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Strips hyphens/spaces so bank transfers like "TK20261220ABCD" match "TK-20261220-ABCD". */
export function compactTicketCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** Extracts candidate ticket codes from a bank transfer description. */
export function extractTicketCandidates(content: string): string[] {
  const upper = content.toUpperCase();
  const matches = new Set<string>();

  // Match TK-YYYYMMDD-XXXX or TKYYYYMMDDXXXX
  const re = /TK-?\d{8}-?[A-Z0-9]{4}/g;
  for (const m of upper.matchAll(re)) {
    const clean = compactTicketCode(m[0]);
    if (clean.length === 14) {
      matches.add(`${clean.slice(0, 2)}-${clean.slice(2, 10)}-${clean.slice(10)}`);
      matches.add(clean);
    }
  }
  return [...matches];
}

export async function loadPay2SAndBankConfig(): Promise<{ pay2s: Pay2SConfig; vietqr: VietQRConfig }> {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("key, value").in("key", ["pay2s", "vietqr"]);
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  const dbPay2s = (map.pay2s as Partial<Pay2SConfig> | undefined) ?? {};
  const vietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };

  const pay2s: Pay2SConfig = {
    mode: dbPay2s.mode ?? (process.env.PAY2S_MODE === "gateway" ? "gateway" : "webhook"),
    webhook_token: dbPay2s.webhook_token || process.env.PAY2S_WEBHOOK_TOKEN || "",
    partner_code: dbPay2s.partner_code || process.env.PAY2S_PARTNER_CODE || "",
    access_key: dbPay2s.access_key || process.env.PAY2S_ACCESS_KEY || "",
    secret_key: dbPay2s.secret_key || process.env.PAY2S_SECRET_KEY || "",
  };

  return { pay2s, vietqr };
}

interface GatewayCreateResult {
  payUrl: string | null;
  error?: string;
}

/**
 * Calls Pay2S Payment Gateway V1 (`https://payment.pay2s.vn/v1/gateway/api/create`)
 * using the official HMAC-SHA256 signature specification (`bankAccounts=Array`).
 */
export async function createPay2SGatewayOrder(params: {
  ticketCode: string;
  amount: number;
  pay2s: Pay2SConfig;
  vietqr: VietQRConfig;
  siteUrl: string;
}): Promise<GatewayCreateResult> {
  const { pay2s, vietqr } = params;
  if (!pay2s.partner_code || !pay2s.access_key || !pay2s.secret_key) {
    return { payUrl: null, error: "Chưa cấu hình đầy đủ Partner Code / Access Key / Secret Key của Pay2S." };
  }

  const orderId = compactTicketCode(params.ticketCode); // Pay2S requires 10-32 alphanumeric chars without hyphens
  const requestId = `${orderId}${Date.now().toString().slice(-6)}`;
  const amount = Math.round(params.amount);
  const orderInfo = `Thanh toan ${orderId}`;
  const baseUrl = params.siteUrl.replace(/\/$/, "");
  const redirectUrl = `${baseUrl}/don-hang/${encodeURIComponent(params.ticketCode)}`;
  const ipnUrl = `${baseUrl}/api/payment/pay2s/ipn`;
  const requestType = "pay2s";

  const rawHash =
    `accessKey=${pay2s.access_key}` +
    `&amount=${amount}` +
    `&bankAccounts=Array` +
    `&ipnUrl=${ipnUrl}` +
    `&orderId=${orderId}` +
    `&orderInfo=${orderInfo}` +
    `&partnerCode=${pay2s.partner_code}` +
    `&redirectUrl=${redirectUrl}` +
    `&requestId=${requestId}` +
    `&requestType=${requestType}`;

  const signature = crypto.createHmac("sha256", pay2s.secret_key).update(rawHash).digest("hex");

  const payload = {
    accessKey: pay2s.access_key,
    partnerCode: pay2s.partner_code,
    partnerName: "HE THONG TAI KHOAN SO GIA SI",
    requestId,
    amount,
    orderId,
    orderInfo,
    requestType,
    bankAccounts: [
      {
        account_number: vietqr.account_no,
        bank_id: vietqr.bank_id.toLowerCase(),
      },
    ],
    redirectUrl,
    ipnUrl,
    signature,
  };

  try {
    const res = await fetch("https://payment.pay2s.vn/v1/gateway/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { payUrl?: string; message?: string; resultCode?: number };
    if (!res.ok || !data.payUrl) {
      return { payUrl: null, error: data.message ?? "Pay2S Gateway không trả về link thanh toán." };
    }
    return { payUrl: data.payUrl };
  } catch {
    return { payUrl: null, error: "Không thể kết nối tới cổng thanh toán Pay2S." };
  }
}
