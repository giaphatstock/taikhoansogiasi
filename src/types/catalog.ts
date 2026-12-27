export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export interface Category {
  id: string;
  name: string;
  slug: string;
  /** Lucide icon name (kebab or Pascal) resolved in <CategoryIcon /> */
  icon: string;
  sort_order: number;
  is_active: boolean;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  original_price: number;
  sale_price: number;
  warranty_policy: string;
  stock_status: StockStatus;
  sort_order: number;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  thumbnail_url: string | null;
  badge: string | null;
  is_featured: boolean;
  is_active: boolean;
  variants: ProductVariant[];
}

export interface CartLine {
  variantId: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  thumbnailUrl?: string | null;
}
