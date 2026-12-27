import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhoneDigits } from "@/lib/affiliate";

export interface RawClientFingerprint {
  device_id?: string | null;
  fp_hash?: string | null;
  canvas_hash?: string | null;
  webgl_hash?: string | null;
  webgl_renderer?: string | null;
  audio_hash?: string | null;
  font_hash?: string | null;
  cpu_cores?: number | null;
  device_memory?: number | null;
  timezone?: string | null;
  language?: string | null;
  screen?: string | null;
  webdriver?: boolean | null;
}

export interface UserSignalRecord {
  ips: string[];
  devices: string[];
  fps: string[];
  phones: string[];
  canonical_emails: string[];
  updated_at: string;
}

const USER_SIGNALS_KEY = "user_signals_v1";

const DISPOSABLE_DOMAINS = new Set([
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "10minutemail.com",
  "10minutemail.net",
  "guerrillamail.com",
  "guerrillamailblock.com",
  "sharklasers.com",
  "mailinator.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "dispostable.com",
  "trashmail.com",
  "getnada.com",
  "maildrop.cc",
  "fakeinbox.com",
  "mohmal.com",
  "mailnesia.com",
  "throwawaymail.com",
  "mintemail.com",
  "emailondeck.com",
  "tmpmail.org",
  "tmpmail.net",
  "moakt.com",
  "dropmail.me",
  "harakirimail.com",
  "mytemp.email",
  "internxt.com",
]);

const FAKE_PHONE_PATTERNS = [
  /^(\d)\1{8,}$/, // 0000000000, 9999999999
  /^0(123456789|987654321|912345678|900000000|888888888|999999999)$/,
];

const SUSPICIOUS_GPU_RE = /(swiftshader|llvmpipe|mesa offscreen|virtualbox|vmware|parallels|softpipe|microsoft basic render)/i;
const HEADLESS_UA_RE = /(headlesschrome|phantomjs|puppeteer|playwright|selenium|webdriver|curl\/|python-requests|httpclient)/i;

/**
 * Canonicalizes email so Gmail dot-tricks and +aliases collapse to the same identity:
 * e.g. "a.b.c+promo1@googlemail.com" -> "abc@gmail.com"
 */
export function canonicalizeEmail(raw: string | null | undefined): string {
  const clean = (raw ?? "").trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at <= 0) return clean;
  let local = clean.slice(0, at);
  let domain = clean.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  const plus = local.indexOf("+");
  if (plus !== -1) local = local.slice(0, plus);
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

export function isDisposableEmail(email: string | null | undefined): boolean {
  const clean = (email ?? "").trim().toLowerCase();
  const at = clean.indexOf("@");
  if (at <= 0) return false;
  const domain = clean.slice(at + 1);
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  // Catch subdomains of known disposable providers
  for (const d of DISPOSABLE_DOMAINS) {
    if (domain.endsWith(`.${d}`)) return true;
  }
  return false;
}

export function isSuspiciousPhone(phone: string | null | undefined): boolean {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return false; // optional field
  if (digits.length < 9 || digits.length > 11) return true;
  for (const re of FAKE_PHONE_PATTERNS) {
    if (re.test(digits)) return true;
  }
  return false;
}

export interface FraudAssessment {
  riskScore: number;
  flags: string[];
  blockAllReward: boolean;
}

/**
 * Evaluates multi-layer fraud signals:
 * - Browser fingerprint (Canvas/WebGL/Audio/Font, webdriver, VM GPU, low CPU cores)
 * - IP vs Browser timezone / language proxy mismatch (using Vercel Geo headers)
 * - Server-side request header / headless / automation anomalies
 * - Disposable email / fake phone patterns
 */
export function evaluateFraudRisk(params: {
  req: Request;
  email: string;
  phone?: string | null;
  fp?: RawClientFingerprint | null;
}): FraudAssessment {
  const { req, email, phone, fp } = params;
  let riskScore = 0;
  const flags: string[] = [];

  const ua = req.headers.get("user-agent") ?? "";
  const ipTimezone = req.headers.get("x-vercel-ip-timezone")?.trim() ?? "";
  const ipCountry = req.headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  const secChUa = req.headers.get("sec-ch-ua") ?? "";
  const acceptLang = req.headers.get("accept-language") ?? "";

  // 1. Disposable / temporary email
  if (isDisposableEmail(email)) {
    riskScore += 75;
    flags.push("disposable_email");
  }

  // 2. Fake phone pattern
  if (isSuspiciousPhone(phone)) {
    riskScore += 35;
    flags.push("suspicious_phone");
  }

  // 3. Headless / automation UA & header fingerprint anomalies
  if (HEADLESS_UA_RE.test(ua)) {
    riskScore += 80;
    flags.push("headless_ua");
  }
  if (/Chrome\/\d+/.test(ua) && !secChUa && !/Mobile|Android|iPhone/i.test(ua)) {
    riskScore += 25;
    flags.push("missing_sec_ch_ua");
  }
  if (!acceptLang) {
    riskScore += 20;
    flags.push("missing_accept_lang");
  }

  // 4. Client fingerprint checks (WebDriver, VM GPU, low CPU clone, proxy timezone mismatch)
  if (fp) {
    if (fp.webdriver) {
      riskScore += 85;
      flags.push("navigator_webdriver");
    }
    if (fp.webgl_renderer && SUSPICIOUS_GPU_RE.test(fp.webgl_renderer)) {
      riskScore += 45;
      flags.push("vm_software_gpu");
    }
    if (typeof fp.cpu_cores === "number" && fp.cpu_cores > 0 && fp.cpu_cores <= 2) {
      riskScore += 20;
      flags.push("low_cpu_vm_signal");
    }
    // Timezone mismatch between Vercel IP Geo and browser Intl timezone (proxy/VPN indicator)
    if (ipTimezone && fp.timezone && ipTimezone !== fp.timezone) {
      // Allow Asia/Ho_Chi_Minh <-> Asia/Saigon equivalence
      const norm = (tz: string) => (tz === "Asia/Saigon" ? "Asia/Ho_Chi_Minh" : tz);
      if (norm(ipTimezone) !== norm(fp.timezone)) {
        riskScore += 30;
        flags.push("proxy_timezone_mismatch");
      }
    }
    if (ipCountry && ipCountry !== "VN" && fp.language?.toLowerCase().startsWith("vi")) {
      riskScore += 20;
      flags.push("ip_lang_mismatch");
    }
  }

  return {
    riskScore,
    flags,
    blockAllReward: riskScore >= 70,
  };
}

function appendUnique(list: string[] | undefined, value: string | null | undefined, limit = 12): string[] {
  const clean = (value ?? "").trim();
  const set = new Set(list ?? []);
  if (clean) set.add(clean);
  return Array.from(set).slice(-limit);
}

export async function loadUserSignalsMap(): Promise<Record<string, UserSignalRecord>> {
  const admin = createAdminClient();
  const { data } = await admin.from("app_settings").select("value").eq("key", USER_SIGNALS_KEY).maybeSingle();
  if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) return {};
  return data.value as Record<string, UserSignalRecord>;
}

/**
 * Records a user's IP, device_id, browser fingerprint hash (Canvas+WebGL+Audio+Font), phone,
 * and canonical email right from account registration, login, affiliate page visit, and checkout.
 */
export async function recordUserSignals(params: {
  userId?: string | null;
  email?: string | null;
  ip?: string | null;
  deviceId?: string | null;
  fpHash?: string | null;
  phone?: string | null;
}): Promise<void> {
  const keys: string[] = [];
  if (params.userId) keys.push(`uid:${params.userId}`);
  const canonEmail = canonicalizeEmail(params.email);
  if (canonEmail) keys.push(`email:${canonEmail}`);
  if (keys.length === 0) return;

  const map = await loadUserSignalsMap();
  const cleanPhone = normalizePhoneDigits(params.phone);
  const now = new Date().toISOString();

  for (const k of keys) {
    const cur = map[k];
    map[k] = {
      ips: appendUnique(cur?.ips, params.ip),
      devices: appendUnique(cur?.devices, params.deviceId),
      fps: appendUnique(cur?.fps, params.fpHash),
      phones: appendUnique(cur?.phones, cleanPhone),
      canonical_emails: appendUnique(cur?.canonical_emails, canonEmail),
      updated_at: now,
    };
  }

  const admin = createAdminClient();
  await admin.from("app_settings").upsert({ key: USER_SIGNALS_KEY, value: map });
}

/**
 * Checks whether any recorded registration/login/activity signal of the referrer
 * overlaps with the buyer's registration/login/checkout signals.
 */
export function hasSignalOverlap(
  referrerSignals: UserSignalRecord | undefined,
  buyerSignals: UserSignalRecord | undefined,
  buyerLive: { ip?: string | null; deviceId?: string | null; fpHash?: string | null; phone?: string | null; email?: string | null },
): boolean {
  if (!referrerSignals) return false;
  const buyerIps = new Set([...(buyerSignals?.ips ?? []), ...(buyerLive.ip ? [buyerLive.ip] : [])]);
  const buyerDevices = new Set([...(buyerSignals?.devices ?? []), ...(buyerLive.deviceId ? [buyerLive.deviceId] : [])]);
  const buyerFps = new Set([...(buyerSignals?.fps ?? []), ...(buyerLive.fpHash ? [buyerLive.fpHash] : [])]);
  const cleanPhone = normalizePhoneDigits(buyerLive.phone);
  const buyerPhones = new Set([...(buyerSignals?.phones ?? []), ...(cleanPhone ? [cleanPhone] : [])]);
  const canonEmail = canonicalizeEmail(buyerLive.email);
  const buyerEmails = new Set([...(buyerSignals?.canonical_emails ?? []), ...(canonEmail ? [canonEmail] : [])]);

  if (referrerSignals.ips.some((x) => buyerIps.has(x))) return true;
  if (referrerSignals.devices.some((x) => buyerDevices.has(x))) return true;
  if (referrerSignals.fps.some((x) => buyerFps.has(x))) return true;
  if (referrerSignals.phones.some((x) => buyerPhones.has(x))) return true;
  if (referrerSignals.canonical_emails.some((x) => buyerEmails.has(x))) return true;
  return false;
}
