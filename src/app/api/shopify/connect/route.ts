import { NextRequest, NextResponse } from "next/server";
import { normalizeShopDomain, verifyAccessToken } from "@/lib/shopify/client";
import { requireApiUser, isResponse } from "@/lib/session";
import { saveStoreConnection } from "@/lib/stores";

/**
 * Connect with a custom-app Admin API access token (Shopify admin > Settings > Apps > Develop apps,
 * scope read_products). Works without a public Shopify app listing.
 */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { shop: rawShop, accessToken } = await req.json().catch(() => ({}));
  const shop = normalizeShopDomain(rawShop);
  if (!shop) return NextResponse.json({ error: "Enter your store as your-store.myshopify.com" }, { status: 400 });
  if (typeof accessToken !== "string" || !/^shpat_[A-Za-z0-9]+$/.test(accessToken.trim())) {
    return NextResponse.json({ error: "Paste the Admin API access token (it starts with shpat_)." }, { status: 400 });
  }
  try {
    const info = await verifyAccessToken(shop, accessToken.trim());
    const storeId = await saveStoreConnection(s.user.id, shop, accessToken.trim(), info.scopes);
    return NextResponse.json({ success: true, storeId, shopName: info.name });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Could not connect to Shopify." }, { status: 400 });
  }
}
