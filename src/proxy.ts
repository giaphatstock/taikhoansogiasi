import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

const STAFF_ROLES = ["super_admin", "admin", "staff"];

export async function proxy(request: NextRequest) {
  const { response, supabase, userId } = await updateSession(request);
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (!userId) {
      const url = request.nextUrl.clone();
      url.pathname = "/dang-nhap";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    const { data } = await supabase.from("profiles").select("role").eq("id", userId).single();
    if (!data || !STAFF_ROLES.includes(data.role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  if ((pathname === "/dang-nhap" || pathname === "/dang-ky") && userId) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  // Only run auth proxy on protected/auth routes so public storefront pages have 0ms middleware overhead.
  matcher: ["/admin/:path*", "/dang-nhap", "/dang-ky"],
};
