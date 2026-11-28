import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { loadProduct } from "@/lib/listings";
import { suggestMarketplaceCategoriesWithAI } from "@/lib/ai/provider";

export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { productId } = await req.json().catch(() => ({}));
  const product = await loadProduct(s.supabase, productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  const suggestions = await suggestMarketplaceCategoriesWithAI(product);
  await s.supabase.from("products").update({ suggested_marketplace_categories: suggestions, updated_at: new Date().toISOString() }).eq("id", product.id);
  return NextResponse.json({ success: true, productId, suggestions });
}
