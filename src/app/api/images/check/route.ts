import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { loadProduct, MARKETPLACES } from "@/lib/listings";
import { checkMarketplaceImages } from "@/lib/images/checker";
import { measureImages } from "@/lib/images/measure";
import type { MarketplaceId } from "@/types";

export const maxDuration = 60;

/** Downloads the product's images, measures size and background, and applies the marketplace rules. */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { productId, marketplaceId } = await req.json().catch(() => ({}));
  const product = await loadProduct(s.supabase, productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  const m: MarketplaceId = MARKETPLACES.includes(marketplaceId) ? marketplaceId : "amazon";
  const measured = await measureImages(product.images.slice(0, 8).map((i) => i.url));
  return NextResponse.json({ success: true, productId, marketplaceId: m, imageChecks: await checkMarketplaceImages(product.images, m, measured) });
}
