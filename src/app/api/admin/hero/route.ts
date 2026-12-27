import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole, writeAuditLog } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { HERO_SETTINGS_KEY } from "@/lib/db/hero";
import { DEFAULT_HERO_SLIDES, normalizeHeroSlides, type HeroSlideItem } from "@/lib/hero";

export async function GET() {
  const auth = await requireRole(["super_admin", "admin", "staff"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data } = await admin
    .from("app_settings")
    .select("value")
    .eq("key", HERO_SETTINGS_KEY)
    .maybeSingle();

  const slides = data?.value ? normalizeHeroSlides(data.value) : DEFAULT_HERO_SLIDES;
  return NextResponse.json({ slides });
}

export async function PUT(req: Request) {
  const auth = await requireRole(["super_admin", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await req.json()) as { slides?: HeroSlideItem[] };
  if (!Array.isArray(body.slides) || body.slides.length === 0) {
    return NextResponse.json({ error: "Cần ít nhất 1 slide banner." }, { status: 400 });
  }

  const normalized = normalizeHeroSlides(body.slides);
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: HERO_SETTINGS_KEY, value: normalized });

  if (error) {
    return NextResponse.json({ error: `Không thể lưu banner: ${error.message}` }, { status: 500 });
  }

  revalidateTag("hero", "max");
  revalidatePath("/");

  await writeAuditLog({
    actorId: auth.actor.id,
    source: "web_admin",
    action: "hero.update",
    details: { slideCount: normalized.length },
  });

  return NextResponse.json({ ok: true, slides: normalized });
}
