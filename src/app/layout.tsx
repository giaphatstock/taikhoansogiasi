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
  const description =
    "Mua tài khoản số, phần mềm bản quyền, AI & giải trí: ChatGPT, Gemini, Netflix Premium... Giao nhanh trong 24h, bảo hành uy tín.";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://taikhoansogiasi.vercel.app";

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${brand} – ChatGPT, Gemini, Netflix uy tín`,
      template: `%s | ${brand}`,
    },
    description,
    openGraph: {
      type: "website",
      locale: "vi_VN",
      siteName: brand,
      title: `${brand} – ChatGPT, Gemini, Netflix uy tín`,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: `${brand} – ChatGPT, Gemini, Netflix uy tín`,
      description,
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${beVietnam.variable} h-full antialiased`}>
      <body className="relative flex min-h-full flex-col">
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
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
