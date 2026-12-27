import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PARTNER_OWNERS_KEY = "partner_owners_v1";

export async function loadPartnerOwnersMap(): Promise<Record<string, string[]>> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", PARTNER_OWNERS_KEY)
    .maybeSingle();

  if (!data?.value || typeof data.value !== "object" || Array.isArray(data.value)) return {};
  return data.value as Record<string, string[]>;
}

export async function savePartnerOwnersMap(map: Record<string, string[]>): Promise<void> {
  const admin = createAdminClient();
  await admin.from("app_settings").upsert({ key: PARTNER_OWNERS_KEY, value: map });
}

export function mergeOwnerIds(primaryUserId: string | null | undefined, extraIds: string[] | undefined): string[] {
  const set = new Set<string>();
  if (primaryUserId) set.add(primaryUserId);
  for (const id of extraIds ?? []) {
    if (id) set.add(id);
  }
  return Array.from(set);
}

/**
 * Resolves the signed-in user as an authorized owner of the active partner deployment
 * (`NEXT_PUBLIC_PARTNER_SLUG`), supporting unlimited co-owners per partner store.
 */
export async function resolveActivePartnerOwner() {
  const activeSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
  if (!activeSlug) {
    return { error: "Kênh Đối tác chỉ hoạt động trên trang web riêng của Đối tác.", status: 403 as const };
  }

  const sb = await createClient();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) return { error: "Vui lòng đăng nhập.", status: 401 as const };

  const admin = createAdminClient();
  const [{ data: partner }, ownersMap] = await Promise.all([
    admin.from("partners").select("*").eq("slug", activeSlug).maybeSingle(),
    loadPartnerOwnersMap(),
  ]);

  if (!partner) {
    return { error: "Không tìm thấy cấu hình cửa hàng đối tác này.", status: 404 as const };
  }

  const allOwnerIds = mergeOwnerIds(partner.user_id, ownersMap[partner.id]);
  if (!allOwnerIds.includes(userData.user.id)) {
    return {
      error: "Tài khoản này không phải chủ cửa hàng của trang đối tác này.",
      status: 403 as const,
    };
  }

  return { user: userData.user, partner };
}
