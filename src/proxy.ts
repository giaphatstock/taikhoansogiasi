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
  matcher: ["/((?!api/telegram|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
