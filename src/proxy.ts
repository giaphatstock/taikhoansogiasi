import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { timer } from "@/lib/timing";

const STAFF_ROLES = ["super_admin", "admin", "staff"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const partnerSlug = (process.env.NEXT_PUBLIC_PARTNER_SLUG ?? "").trim().toLowerCase();
  const isPartnerSite = Boolean(partnerSlug);
  const tm = timer();
  const finish = (res: NextResponse) => {
    const v = tm.value();
    if (v) res.headers.set("Server-Timing", v);
    return res;
  };

  // Strict route separation between main site and partner sites:
  // - Main site has NO /doi-tac portal (partners must visit their own Vercel domain)
  // - Partner sites have NO /admin panel (main admin only lives on taikhoansogiasi)
  if (!isPartnerSite && pathname.startsWith("/doi-tac")) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (isPartnerSite && pathname.startsWith("/admin")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const { response, supabase, userId } = await tm.t("proxy_auth", () => updateSession(request));

  if (pathname.startsWith("/admin")) {
    if (!userId) {
      const url = request.nextUrl.clone();
      url.pathname = "/dang-nhap";
      url.searchParams.set("next", pathname);
      return finish(NextResponse.redirect(url));
    }
    const { data } = await tm.t("proxy_db_profile", async () =>
      supabase.from("profiles").select("role").eq("id", userId).single(),
    );
    if (!data || !STAFF_ROLES.includes(data.role)) {
      return finish(NextResponse.redirect(new URL("/", request.url)));
    }
  }

  if (pathname.startsWith("/doi-tac") && !userId) {
    const url = request.nextUrl.clone();
    url.pathname = "/dang-nhap";
    url.searchParams.set("next", pathname);
    return finish(NextResponse.redirect(url));
  }

  if ((pathname === "/dang-nhap" || pathname === "/dang-ky") && userId) {
    return finish(NextResponse.redirect(new URL("/", request.url)));
  }

  return finish(response);
}

export const config = {
  // Only run proxy on protected/auth routes so public storefront pages have 0ms middleware overhead.
  matcher: ["/admin/:path*", "/doi-tac/:path*", "/dang-nhap", "/dang-ky"],
};
