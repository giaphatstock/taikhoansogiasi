import type { Metadata } from "next";
import { Suspense } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";
import { CartProvider } from "@/components/cart/cart-provider";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { TopLoader } from "@/components/store/top-loader";
import { getActivePartner } from "@/lib/partner";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const partner = await getActivePartner();
  const brand = partner?.brand_name || "HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ";
  return {
    title: {
      default: `${brand} – ChatGPT, Gemini, Netflix uy tín`,
      template: `%s | ${brand}`,
    },
    description:
      "Mua tài khoản số, phần mềm bản quyền, AI & giải trí: ChatGPT, Gemini, Netflix Premium... Giao nhanh trong 24h, bảo hành uy tín.",
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${beVietnam.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <TopLoader />
        </Suspense>
        <AuthProvider>
          <CartProvider>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer />
            <CartDrawer />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
