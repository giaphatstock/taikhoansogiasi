import { createClient } from "@supabase/supabase-js";

/**
 * Stateless public Supabase client (does NOT touch cookies).
 * Safe inside ISR pages and unstable_cache so storefront pages can be cached & prefetched at the edge.
 */
export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
