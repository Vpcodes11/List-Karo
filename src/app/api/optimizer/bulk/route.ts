import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse, getPlan } from "@/lib/session";
import { PLANS } from "@/lib/payments/service";
import { optimizeAndSave, marketplaceBlocked, MARKETPLACES } from "@/lib/listings";
import { measureImages } from "@/lib/images/measure";
import { mapProduct } from "@/lib/workspace";
import type { MarketplaceId } from "@/types";

export const maxDuration = 300;

async function isSingleMarketplacePlan(supabase: any, userId: string) {
  const { plan } = await getPlan(supabase, userId);
  return (PLANS[plan as keyof typeof PLANS]?.marketplacesAllowed ?? 1) < MARKETPLACES.length;
}
/** Per request; the page can call again for the next batch. */
const MAX_LISTINGS = 40;

export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { productIds, marketplaceIds } = await req.json().catch(() => ({}));
  let q = s.supabase.from("products").select("*, variants(*)").order("created_at", { ascending: false });
  if (Array.isArray(productIds) && productIds.length) q = q.in("id", productIds);
  const { data } = await q.limit(200);
  const products = (data || []).map(mapProduct);
  const requested: MarketplaceId[] = Array.isArray(marketplaceIds) && marketplaceIds.length ? marketplaceIds.filter((m: MarketplaceId) => MARKETPLACES.includes(m)) : MARKETPLACES;
  const targets: MarketplaceId[] = [];
  const skipped: string[] = [];
  const singleMarketplace = await isSingleMarketplacePlan(s.supabase, s.user.id);
  for (const m of requested) {
    // Checked in order, so a Free account gets its first marketplace and a note about the rest.
    if ((await marketplaceBlocked(s.supabase, s.user.id, m)) || (targets.length >= 1 && singleMarketplace)) skipped.push(m);
    else targets.push(m);
  }

  const started = Date.now();
  const results: Array<{ productId: string; marketplaceId: MarketplaceId; title?: string; status: string; error?: string }> = [];
  let remaining = 0;
  for (const product of products) {
    const measured = await measureImages(product.images.slice(0, 4).map((i) => i.url));
    for (const m of targets) {
      if (results.length >= MAX_LISTINGS || Date.now() - started > 240_000) {
        remaining++;
        continue;
      }
      try {
        const cat = product.selected_marketplace_categories?.[m] || product.suggested_marketplace_categories?.[m];
        const r = await optimizeAndSave(s.supabase, s.user.id, product, m, cat, measured);
        results.push({ productId: product.id, marketplaceId: m, title: r.listing.optimized?.title, status: r.listing.status });
      } catch (e: any) {
        results.push({ productId: product.id, marketplaceId: m, status: "error", error: e?.message || "failed" });
      }
    }
  }
  return NextResponse.json({ success: true, skippedMarketplaces: skipped, totalOptimized: results.filter((r) => r.status !== "error").length, remaining, results });
}
