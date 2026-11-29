import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MarketplaceId, OptimizedListingData, Product } from "@/types";
import { optimizeProductListingWithAI, type SellerDetails } from "@/lib/ai/provider";
import { validateListingForMarketplace } from "@/lib/marketplaces/rules";
import { checkMarketplaceImages } from "@/lib/images/checker";
import { measureImages } from "@/lib/images/measure";
import { mapProduct } from "@/lib/workspace";
import { getPlan } from "@/lib/session";
import { PLANS } from "@/lib/payments/service";

export const MARKETPLACES: MarketplaceId[] = ["amazon", "flipkart", "meesho", "myntra", "jiomart"];

export async function loadProduct(supabase: SupabaseClient, id: string): Promise<Product | null> {
  const { data } = await supabase.from("products").select("*, variants(*)").eq("id", id).maybeSingle();
  return data ? mapProduct(data) : null;
}

export async function sellerDetails(supabase: SupabaseClient, userId: string): Promise<SellerDetails> {
  const { data } = await supabase.from("profiles").select("seller_details").eq("id", userId).maybeSingle();
  return (data?.seller_details as SellerDetails) || {};
}

/** Validates, checks images (measured) and upserts one listing. RLS makes sure it's the user's product. */
export async function saveListing(
  supabase: SupabaseClient,
  product: Product,
  marketplaceId: MarketplaceId,
  optimized: OptimizedListingData,
  category?: string | null,
  measured?: Record<string, any>
) {
  const validation = validateListingForMarketplace(optimized, marketplaceId);
  const imageChecks = await checkMarketplaceImages(product.images, marketplaceId, measured ?? (await measureImages(product.images.slice(0, 4).map((i) => i.url))));
  const status = !validation.isValid || imageChecks.some((c) => c.status === "rejected") ? "needs_attention" : "valid";
  const row = {
    product_id: product.id,
    marketplace_id: marketplaceId,
    category: category ?? null,
    optimized,
    validation_errors: { missingFields: validation.missingFields, warnings: validation.warnings, fieldErrors: validation.fieldErrors },
    image_checks: imageChecks,
    status,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase.from("product_listings").upsert(row, { onConflict: "product_id,marketplace_id" }).select().single();
  if (error) throw new Error(error.message);
  return { listing: data, validation, imageChecks };
}

/** AI-writes and saves one listing. */
export async function optimizeAndSave(supabase: SupabaseClient, userId: string, product: Product, marketplaceId: MarketplaceId, category?: string | null, measured?: Record<string, any>) {
  const optimized = await optimizeProductListingWithAI(product, marketplaceId, category || undefined, await sellerDetails(supabase, userId));
  return saveListing(supabase, product, marketplaceId, optimized, category, measured);
}

/** Free plan: one marketplace (the first one used). Returns an error message or null. */
export async function marketplaceBlocked(supabase: SupabaseClient, userId: string, marketplaceId: MarketplaceId): Promise<string | null> {
  const { plan } = await getPlan(supabase, userId);
  const allowed = PLANS[plan as keyof typeof PLANS]?.marketplacesAllowed ?? 1;
  if (allowed >= MARKETPLACES.length) return null;
  const { data } = await supabase.from("product_listings").select("marketplace_id").limit(1000);
  const used = new Set((data || []).map((r: any) => r.marketplace_id));
  if (used.has(marketplaceId) || used.size < allowed) return null;
  return `The Free plan covers one marketplace (${Array.from(used).join(", ")}). Upgrade to list on ${marketplaceId} too.`;
}
