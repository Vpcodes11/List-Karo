import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { marketplaceBlocked, loadProduct, saveListing, MARKETPLACES } from "@/lib/listings";
import type { MarketplaceId } from "@/types";

/** Saves a listing the seller edited by hand. */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { productId, marketplaceId, optimized, category } = await req.json().catch(() => ({}));
  if (!MARKETPLACES.includes(marketplaceId) || !optimized?.title) return NextResponse.json({ error: "Missing listing data." }, { status: 400 });
  const blocked = await marketplaceBlocked(s.supabase, s.user.id, marketplaceId);
  if (blocked) return NextResponse.json({ error: blocked, upgrade: true }, { status: 402 });
  const product = await loadProduct(s.supabase, productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  try {
    return NextResponse.json({ success: true, ...(await saveListing(s.supabase, product, marketplaceId as MarketplaceId, optimized, category)) });
  } catch (e) {
    console.error("save listing failed", e);
    return NextResponse.json({ error: "Could not save the listing." }, { status: 500 });
  }
}
