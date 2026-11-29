import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { marketplaceBlocked, loadProduct, optimizeAndSave, MARKETPLACES } from "@/lib/listings";
import type { MarketplaceId } from "@/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { productId, marketplaceId, category } = await req.json().catch(() => ({}));
  if (!productId || !MARKETPLACES.includes(marketplaceId)) return NextResponse.json({ error: "productId and marketplaceId are required" }, { status: 400 });
  const blocked = await marketplaceBlocked(s.supabase, s.user.id, marketplaceId);
  if (blocked) return NextResponse.json({ error: blocked, upgrade: true }, { status: 402 });
  const product = await loadProduct(s.supabase, productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  try {
    const cat = category || product.selected_marketplace_categories?.[marketplaceId as MarketplaceId] || product.suggested_marketplace_categories?.[marketplaceId as MarketplaceId];
    return NextResponse.json({ success: true, ...(await optimizeAndSave(s.supabase, s.user.id, product, marketplaceId, cat)) });
  } catch (e: any) {
    console.error("optimize failed", e);
    return NextResponse.json({ error: e?.message?.startsWith("AI listing writer") ? e.message : "Failed to optimize listing" }, { status: 502 });
  }
}
