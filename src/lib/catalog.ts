import type { Category, Product, ProductVariant, StockStatus } from "@/types/catalog";

/**
 * Seed catalog used by the storefront until Phase 3 swaps the data source to Supabase.
 * Shapes mirror the SQL schema (categories / products / product_variants).
 * Prices are sample data.
 */

export const categories: Category[] = [
  { id: "c-ai", name: "AI & Công cụ", slug: "ai", icon: "Sparkles", sort_order: 1, is_active: true },
  { id: "c-ent", name: "Giải trí", slug: "giai-tri", icon: "Clapperboard", sort_order: 2, is_active: true },
  { id: "c-music", name: "Âm nhạc", slug: "am-nhac", icon: "Music", sort_order: 3, is_active: true },
  { id: "c-edu", name: "Học tập", slug: "hoc-tap", icon: "GraduationCap", sort_order: 4, is_active: true },
  { id: "c-design", name: "Thiết kế & Làm việc", slug: "thiet-ke", icon: "Palette", sort_order: 5, is_active: true },
  { id: "c-vpn", name: "VPN & Bảo mật", slug: "vpn", icon: "ShieldCheck", sort_order: 6, is_active: true },
];

type V = [name: string, original: number, sale: number, warranty?: string, stock?: StockStatus];

function variants(productId: string, rows: V[]): ProductVariant[] {
  return rows.map(([name, original, sale, warranty, stock], i) => ({
    id: `${productId}-v${i + 1}`,
    product_id: productId,
    name,
    original_price: original,
    sale_price: sale,
    warranty_policy: warranty ?? "Bảo hành trọn thời gian sử dụng, 1 đổi 1 nếu lỗi từ hệ thống.",
    stock_status: stock ?? "in_stock",
    sort_order: i + 1,
  }));
}

interface P {
  id: string;
  cat: string;
  name: string;
  slug: string;
  short: string;
  desc: string;
  badge?: string;
  featured?: boolean;
  rows: V[];
}

function product(p: P): Product {
  return {
    id: p.id,
    category_id: p.cat,
    name: p.name,
    slug: p.slug,
    short_description: p.short,
    description: p.desc,
    thumbnail_url: null,
    badge: p.badge ?? null,
    is_featured: p.featured ?? false,
    is_active: true,
    variants: variants(p.id, p.rows),
  };
}

export const products: Product[] = [
  product({
    id: "p-chatgpt", cat: "c-ai", name: "ChatGPT Plus", slug: "chatgpt-plus", badge: "Bán chạy", featured: true,
    short: "Tài khoản ChatGPT Plus – GPT mới nhất, tạo ảnh, phân tích dữ liệu.",
    desc: "## ChatGPT Plus\nNâng cấp tài khoản ChatGPT Plus với đầy đủ tính năng mới nhất.\n\n- Truy cập mô hình mạnh nhất, ưu tiên tốc độ\n- Tạo ảnh, phân tích file, duyệt web\n- Giao tài khoản qua email trong vòng 24 giờ\n\n**Lưu ý:** Không đổi mật khẩu/email khi chưa được hướng dẫn.",
    rows: [
      ["1 Tháng - Cấp sẵn", 550000, 99000], ["3 Tháng - Cấp sẵn", 1650000, 279000],
      ["6 Tháng - Cấp sẵn", 3300000, 529000], ["1 Năm - Chính chủ", 6600000, 990000, "Bảo hành 12 tháng, hỗ trợ khôi phục khi lỗi.", "low_stock"],
    ],
  }),
  product({
    id: "p-gemini", cat: "c-ai", name: "Google Gemini Advanced", slug: "gemini-advanced", badge: "Hot", featured: true,
    short: "Gemini Advanced kèm 2TB Google One, tích hợp Gmail, Docs.",
    desc: "## Gemini Advanced\nMô hình AI mạnh nhất của Google, kèm dung lượng lưu trữ Google One.\n\n- Context dài, phân tích tài liệu lớn\n- Tích hợp Workspace\n- Kích hoạt trên chính email của bạn (chính chủ)",
    rows: [
      ["1 Tháng - Chính chủ", 489000, 119000], ["3 Tháng - Chính chủ", 1467000, 329000],
      ["12 Tháng - Chính chủ", 5868000, 1190000],
    ],
  }),
  product({
    id: "p-claude", cat: "c-ai", name: "Claude Pro", slug: "claude-pro", badge: "Mới", featured: true,
    short: "Claude Pro – trợ lý AI cho viết lách và lập trình.",
    desc: "## Claude Pro\nTài khoản Claude Pro với hạn mức sử dụng cao, phù hợp lập trình và phân tích tài liệu dài.",
    rows: [["1 Tháng - Cấp sẵn", 520000, 159000], ["3 Tháng - Cấp sẵn", 1560000, 449000]],
  }),
  product({
    id: "p-copilot", cat: "c-ai", name: "GitHub Copilot Pro", slug: "github-copilot-pro",
    short: "Trợ lý lập trình AI ngay trong IDE.",
    desc: "## GitHub Copilot Pro\nGợi ý code thông minh trong VS Code, JetBrains. Kích hoạt chính chủ.",
    rows: [["1 Tháng", 250000, 79000], ["12 Tháng", 2500000, 790000]],
  }),
  product({
    id: "p-netflix", cat: "c-ent", name: "Netflix Premium", slug: "netflix-premium", badge: "Bán chạy", featured: true,
    short: "Netflix Premium 4K, xem trên mọi thiết bị.",
    desc: "## Netflix Premium\nChất lượng 4K Ultra HD, hỗ trợ nhiều thiết bị.\n\n- Profile riêng, không lo trùng lịch sử\n- Bảo hành đổi tài khoản nếu lỗi\n- Giao nhanh qua email",
    rows: [
      ["1 Tháng - Profile riêng", 260000, 59000], ["3 Tháng - Profile riêng", 780000, 169000],
      ["6 Tháng - Profile riêng", 1560000, 319000], ["1 Tháng - Tài khoản riêng", 260000, 189000, undefined, "low_stock"],
    ],
  }),
  product({
    id: "p-youtube", cat: "c-ent", name: "YouTube Premium", slug: "youtube-premium", featured: true,
    short: "Xem YouTube không quảng cáo, phát nền, kèm YouTube Music.",
    desc: "## YouTube Premium\nKhông quảng cáo, phát nền, tải video, kèm YouTube Music Premium.",
    rows: [["1 Tháng - Chính chủ", 79000, 29000], ["6 Tháng - Chính chủ", 474000, 159000], ["12 Tháng - Chính chủ", 948000, 289000]],
  }),
  product({
    id: "p-disney", cat: "c-ent", name: "Disney+ Premium", slug: "disney-plus", badge: "Giảm giá",
    short: "Kho phim Disney, Marvel, Star Wars chất lượng 4K.",
    desc: "## Disney+\nTrọn bộ nội dung Disney, Pixar, Marvel, Star Wars.",
    rows: [["1 Tháng", 169000, 69000], ["6 Tháng", 1014000, 349000, undefined, "out_of_stock"]],
  }),
  product({
    id: "p-spotify", cat: "c-music", name: "Spotify Premium", slug: "spotify-premium", badge: "Hot", featured: true,
    short: "Nghe nhạc không quảng cáo, chất lượng cao.",
    desc: "## Spotify Premium\nNâng cấp chính chủ trên tài khoản của bạn, không quảng cáo, tải nhạc offline.",
    rows: [["1 Tháng - Chính chủ", 59000, 29000], ["3 Tháng - Chính chủ", 177000, 79000], ["12 Tháng - Chính chủ", 708000, 289000]],
  }),
  product({
    id: "p-ytmusic", cat: "c-music", name: "YouTube Music Premium", slug: "youtube-music",
    short: "Nghe nhạc YouTube Music không quảng cáo.",
    desc: "## YouTube Music Premium\nPhát nhạc nền, tải offline, không quảng cáo.",
    rows: [["1 Tháng", 69000, 25000], ["12 Tháng", 828000, 249000]],
  }),
  product({
    id: "p-duolingo", cat: "c-edu", name: "Duolingo Super", slug: "duolingo-super",
    short: "Học ngoại ngữ không giới hạn, không quảng cáo.",
    desc: "## Duolingo Super\nKhông giới hạn trái tim, không quảng cáo, luyện tập thông minh.",
    rows: [["1 Tháng", 169000, 59000], ["12 Tháng", 1690000, 449000]],
  }),
  product({
    id: "p-grammarly", cat: "c-edu", name: "Grammarly Premium", slug: "grammarly-premium",
    short: "Kiểm tra ngữ pháp và văn phong tiếng Anh chuyên nghiệp.",
    desc: "## Grammarly Premium\nSửa lỗi ngữ pháp, gợi ý văn phong, kiểm tra đạo văn.",
    rows: [["1 Tháng", 290000, 69000], ["12 Tháng", 3480000, 590000]],
  }),
  product({
    id: "p-m365", cat: "c-edu", name: "Microsoft 365 Edu", slug: "microsoft-365-edu", badge: "Bán chạy",
    short: "Word, Excel, PowerPoint, OneDrive 1TB.",
    desc: "## Microsoft 365\nBộ Office bản quyền kèm 1TB OneDrive.",
    rows: [["12 Tháng - Tài khoản cấp sẵn", 1400000, 199000]],
  }),
  product({
    id: "p-canva", cat: "c-design", name: "Canva Pro", slug: "canva-pro", badge: "Hot", featured: true,
    short: "Thiết kế chuyên nghiệp với toàn bộ template và công cụ AI.",
    desc: "## Canva Pro\nKho template Premium, xóa nền, Magic Studio, Brand Kit.",
    rows: [["1 Tháng", 119000, 29000], ["12 Tháng - Team", 1190000, 199000], ["Vĩnh viễn - Edu", 1500000, 299000]],
  }),
  product({
    id: "p-capcut", cat: "c-design", name: "CapCut Pro", slug: "capcut-pro",
    short: "Biên tập video chuyên nghiệp, hiệu ứng độc quyền.",
    desc: "## CapCut Pro\nMở khóa hiệu ứng, xuất 4K, không watermark.",
    rows: [["1 Tháng", 179000, 59000], ["12 Tháng", 1790000, 499000]],
  }),
  product({
    id: "p-adobe", cat: "c-design", name: "Adobe Creative Cloud", slug: "adobe-creative-cloud",
    short: "Trọn bộ Photoshop, Illustrator, Premiere Pro...",
    desc: "## Adobe Creative Cloud\nTrọn bộ ứng dụng sáng tạo Adobe, chính chủ.",
    rows: [["1 Tháng", 1500000, 199000, undefined, "low_stock"], ["12 Tháng", 15000000, 1990000]],
  }),
  product({
    id: "p-nordvpn", cat: "c-vpn", name: "NordVPN", slug: "nordvpn",
    short: "VPN tốc độ cao, bảo mật chuẩn quân đội.",
    desc: "## NordVPN\nKết nối nhanh, hơn 6000 máy chủ trên toàn cầu.",
    rows: [["1 Tháng", 250000, 49000], ["12 Tháng", 3000000, 399000]],
  }),
  product({
    id: "p-surfshark", cat: "c-vpn", name: "Surfshark VPN", slug: "surfshark-vpn",
    short: "VPN không giới hạn thiết bị.",
    desc: "## Surfshark\nKết nối không giới hạn thiết bị cùng lúc.",
    rows: [["1 Tháng", 200000, 39000], ["12 Tháng", 2400000, 349000]],
  }),
];

export function getCategories(): Category[] {
  return categories.filter((c) => c.is_active).sort((a, b) => a.sort_order - b.sort_order);
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug);
}

export function getProducts(): Product[] {
  return products.filter((p) => p.is_active);
}

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug && p.is_active);
}

export function getProductsByCategory(categoryId: string): Product[] {
  return getProducts().filter((p) => p.category_id === categoryId);
}

export function getFeatured(): Product[] {
  return getProducts().filter((p) => p.is_featured);
}

export function minVariant(product: Product): ProductVariant {
  return [...product.variants].sort((a, b) => a.sale_price - b.sale_price)[0];
}

export function maxDiscount(product: Product): number {
  return Math.max(
    0,
    ...product.variants.map((v) =>
      v.original_price > 0 ? Math.round(((v.original_price - v.sale_price) / v.original_price) * 100) : 0,
    ),
  );
}
