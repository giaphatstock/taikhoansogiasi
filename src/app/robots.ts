import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.vercel.app").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/", "/doi-tac/", "/checkout", "/don-hang/", "/dang-nhap", "/dang-ky"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
