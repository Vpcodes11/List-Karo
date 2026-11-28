import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExportRecord, MarketplaceTemplate, PricingRule, Product, ProductListing, Store, Subscription, UserProfile } from "@/types";

export interface Workspace {
  users: UserProfile[];
  stores: Store[];
  products: Product[];
  listings: ProductListing[];
  exports: ExportRecord[];
  templates: MarketplaceTemplate[];
  pricingRules: PricingRule[];
  subscriptions: Subscription[];
}

const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));

export function mapProduct(row: any): Product {
  return {
    ...row,
    description_html: row.description_html || "",
    vendor: row.vendor || "",
    product_type: row.product_type || "",
    tags: row.tags || [],
    images: row.images || [],
    variants: (row.variants || []).map((v: any) => ({
      ...v,
      price: num(v.price) ?? 0,
      compare_at_price: num(v.compare_at_price),
      weight: num(v.weight),
      options: v.options || {},
    })),
  };
}

const mapRule = (r: any): PricingRule => ({
  ...r,
  commission_percent: Number(r.commission_percent),
  fixed_fee: Number(r.fixed_fee),
  shipping_fee: Number(r.shipping_fee),
  marketplace_gst_percent: Number(r.marketplace_gst_percent),
});

/** Everything the dashboard shows, for one user, read through row-level security. */
export async function loadWorkspace(supabase: SupabaseClient, userId: string): Promise<Workspace> {
  const [profile, stores, products, listings, exportsRes, templates, rules, subs] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("stores").select("id, user_id, shop_domain, scopes, is_active, synced_at, created_at, updated_at").eq("user_id", userId),
    supabase.from("products").select("*, variants(*)").order("created_at", { ascending: false }).limit(5000),
    supabase.from("product_listings").select("*"),
    supabase.from("exports").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(200),
    supabase.from("marketplace_templates").select("*").eq("is_active", true),
    supabase.from("pricing_rules").select("*"),
    supabase.from("subscriptions").select("*").eq("user_id", userId),
  ]);
  return {
    users: profile.data ? [{ ...profile.data, name: profile.data.full_name || profile.data.email } as any] : [],
    stores: (stores.data || []) as Store[],
    products: (products.data || []).map(mapProduct),
    listings: (listings.data || []) as ProductListing[],
    exports: (exportsRes.data || []) as ExportRecord[],
    templates: (templates.data || []).map((t: any) => ({ ...t, file_format: t.file_format || "xlsx" })) as MarketplaceTemplate[],
    pricingRules: (rules.data || []).map(mapRule),
    subscriptions: (subs.data || []) as Subscription[],
  };
}
