export interface QuotationItem {
  name: string;
  variant: string;
  unit_price: number;
  quantity: number;
}

export interface Quotation {
  id: string;
  quote_code: string;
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
