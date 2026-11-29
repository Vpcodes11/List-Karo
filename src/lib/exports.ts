import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MarketplaceId, ProductListing } from "@/types";
import { MARKETPLACE_CONNECTORS, type EnrichedListingExportItem } from "@/lib/exporters/connector";
import { mapProduct } from "@/lib/workspace";

/** Builds a marketplace upload file from the user's listings (RLS-scoped client). */
export async function buildExport(supabase: SupabaseClient, marketplaceId: MarketplaceId, listingIds?: string[], productIds?: string[]) {
  const connector = MARKETPLACE_CONNECTORS[marketplaceId];
  if (!connector) throw new Error("Unsupported marketplace");
  let q = supabase.from("product_listings").select("*, products(*, variants(*))").eq("marketplace_id", marketplaceId);
  if (listingIds?.length) q = q.in("id", listingIds);
  else if (productIds?.length) q = q.in("product_id", productIds);
  const [{ data: rows, error }, { data: tmpl }] = await Promise.all([
    q,
    supabase.from("marketplace_templates").select("*").eq("marketplace_id", marketplaceId).eq("is_active", true).order("updated_at", { ascending: false }).limit(1),
  ]);
  if (error) throw new Error(error.message);
  const items: EnrichedListingExportItem[] = (rows || [])
    .filter((r: any) => r.products)
    .map((r: any) => {
      const { products, ...listing } = r;
      const product = mapProduct(products);
      return { listing: listing as ProductListing, product, variant: product.variants?.[0] };
    });
  if (!items.length) return null;
  const file = await connector.generateFileExport(items, tmpl?.[0] as any);
  return { file, items, connector };
}

export const contentTypeFor = (format: string) =>
  format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8";
