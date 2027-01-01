import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.shortName,
    description:
      "Mua tài khoản số, phần mềm bản quyền, AI & giải trí giá rẻ: ChatGPT, Netflix, Spotify, Gemini... Giao nhanh trong 24h, bảo hành uy tín.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#3b42a8",
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
