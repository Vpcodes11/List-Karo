import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getShopifyAuthUrl, normalizeShopDomain, shopifyOAuthConfigured } from "@/lib/shopify/client";
import { requireApiUser, isResponse } from "@/lib/session";

export async function GET(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return NextResponse.redirect(new URL("/login?next=/dashboard", req.url));
  const shop = normalizeShopDomain(new URL(req.url).searchParams.get("shop"));
  if (!shop) return NextResponse.redirect(new URL("/dashboard?error=Enter+your+store+as+your-store.myshopify.com", req.url));
  if (!shopifyOAuthConfigured()) return NextResponse.redirect(new URL("/dashboard?error=Shopify+app+login+is+not+set+up+yet.+Use+an+Admin+API+access+token+instead.", req.url));

  const state = crypto.randomBytes(24).toString("hex");
  const res = NextResponse.redirect(getShopifyAuthUrl(shop, state));
  res.cookies.set("shopify_oauth_state", `${state}:${shop}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
