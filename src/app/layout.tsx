import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";
import { CartProvider } from "@/components/cart/cart-provider";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { TopLoader } from "@/components/store/top-loader";
import { RefCapture } from "@/components/store/ref-capture";
import { WelcomeNotice } from "@/components/store/welcome-notice";
import { LuckyWheelWidget } from "@/components/store/lucky-wheel-widget";
import { getActivePartner } from "@/lib/partner";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#3b42a8",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const partner = await getActivePartner();
  const brand = partner?.brand_name || "HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ";
  const defaultTitle = `${brand} | ChatGPT, Netflix, Spotify... Giá Rẻ`;
  const description =
    "Mua tài khoản số, phần mềm bản quyền, AI & giải trí giá rẻ: ChatGPT, Netflix, Spotify, Gemini... Giao nhanh trong 24h, bảo hành uy tín.";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.shop";

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: defaultTitle,
      template: `%s | ${brand}`,
    },
    description,
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/favicon-48x48.png", type: "image/png", sizes: "48x48" },
        { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
        { url: "/icon-192x192.png", type: "image/png", sizes: "192x192" },
        { url: "/favicon.svg", type: "image/svg+xml" },
      ],
      shortcut: [{ url: "/favicon.ico" }],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      type: "website",
      locale: "vi_VN",
      siteName: brand,
      title: defaultTitle,
      description,
      images: [
        {
          url: "/icon-512x512.png",
          width: 512,
          height: 512,
          alt: brand,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description,
      images: ["/icon-512x512.png"],
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const partner = await getActivePartner();
  const brand = partner?.brand_name || "HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ";
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.shop").replace(/\/$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: brand,
        url: siteUrl,
        logo: `${siteUrl}/icon-512x512.png`,
      },
      {
        "@type": "WebSite",
        name: brand,
        url: siteUrl,
      },
    ],
  };

  return (
    <html lang="vi" className={`${beVietnam.variable} h-full antialiased`}>
      <body className="relative flex min-h-full flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div aria-hidden="true" className="storefront-page-glow pointer-events-none fixed inset-0 -z-10" />
        <div aria-hidden="true" className="storefront-page-dots pointer-events-none fixed inset-0 -z-10" />
        <Suspense fallback={null}>
          <TopLoader />
          <RefCapture />
        </Suspense>
        <AuthProvider>
          <CartProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <CartDrawer />
            <WelcomeNotice />
            <LuckyWheelWidget />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
