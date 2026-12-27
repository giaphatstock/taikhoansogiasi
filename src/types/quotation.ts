export type QuotationType = "customer" | "catalog";

export interface QuotationItem {
  variant_id?: string;
  name: string;
  variant: string;
  unit_price: number;
  quantity: number;
}

export interface Quotation {
  id: string;
  quote_code: string;
  quote_type?: QuotationType;
  title: string;
  customer_name: string;
  customer_contact: string | null;
  items_json: QuotationItem[];
  total_amount: number;
  discount_amount: number;
  note: string | null;
  valid_until: string | null;
  created_by: string | null;
  created_at: string;
}

export function getQuotationType(q: Pick<Quotation, "quote_code" | "quote_type">): QuotationType {
  if (q.quote_type === "catalog" || q.quote_code.toUpperCase().startsWith("BGQC-")) {
    return "catalog";
  }
  return "customer";
}
