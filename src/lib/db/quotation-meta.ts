import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_COMPANY, DEFAULT_VIETQR, type CompanyConfig, type VietQRConfig } from "@/lib/vietqr";

export interface QuotationOwnerMeta {
  partner_id: string;
  partner_slug: string;
  brand_name: string;
  zalo: string;
  zalo_url: string;
  website: string;
}

const QUOTATION_OWNERS_KEY = "quotation_owners_v1";

export const FIXED_PARTNER_BANK: VietQRConfig = {
  bank_id: "MB",
  account_no: "0764894250",
  account_name: "BUI GIA PHAT",
};

export async function loadQuotationOwnersMap(): Promise<Record<string, QuotationOwnerMeta>> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", QUOTATION_OWNERS_KEY)
    .maybeSingle();

  if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) return {};
  return data.value as Record<string, QuotationOwnerMeta>;
}

export async function saveQuotationOwnerMeta(quoteCode: string, meta: QuotationOwnerMeta): Promise<void> {
  const admin = createAdminClient();
  const map = await loadQuotationOwnersMap();
  map[quoteCode.toUpperCase()] = meta;
  await admin.from("app_settings").upsert({ key: QUOTATION_OWNERS_KEY, value: map });
}

export async function deleteQuotationOwnerMeta(quoteCode: string): Promise<void> {
  const admin = createAdminClient();
  const map = await loadQuotationOwnersMap();
  const key = quoteCode.toUpperCase();
  if (!(key in map)) return;
  delete map[key];
  await admin.from("app_settings").upsert({ key: QUOTATION_OWNERS_KEY, value: map });
}

/**
 * Resolves company branding and VietQR bank config for a quotation (Web, PDF, Excel).
 * - Partner quotations use partner brand_name, Zalo, website + fixed MB Bank (0764894250 / BUI GIA PHAT).
 * - Main store quotations use app_settings company + vietqr.
 */
export async function resolveQuotationBranding(quoteCode: string): Promise<{
  company: CompanyConfig;
  vietqr: VietQRConfig;
  partnerMeta: QuotationOwnerMeta | null;
}> {
  const admin = createAdminClient();
  const [{ data: settings }, ownersMap] = await Promise.all([
    admin.from("app_settings").select("key, value").in("key", ["vietqr", "company"]),
    loadQuotationOwnersMap(),
  ]);

  const map = Object.fromEntries((settings ?? []).map((r) => [r.key, r.value]));
  const baseVietqr: VietQRConfig = { ...DEFAULT_VIETQR, ...(map.vietqr as Partial<VietQRConfig> | undefined) };
  const baseCompany: CompanyConfig = { ...DEFAULT_COMPANY, ...(map.company as Partial<CompanyConfig> | undefined) };

  const meta = ownersMap[quoteCode.toUpperCase()] ?? null;
  if (!meta) {
    return { company: baseCompany, vietqr: baseVietqr, partnerMeta: null };
  }

  return {
    company: {
      name: meta.brand_name || baseCompany.name,
      zalo: meta.zalo || baseCompany.zalo,
      zalo_url: meta.zalo_url || baseCompany.zalo_url,
      website: meta.website || baseCompany.website,
      address: baseCompany.address,
    },
    vietqr: FIXED_PARTNER_BANK,
    partnerMeta: meta,
  };
}
