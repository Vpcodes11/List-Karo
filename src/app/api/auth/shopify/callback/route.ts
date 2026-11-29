import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForAccessToken, normalizeShopDomain, verifyOAuthHmac } from "@/lib/shopify/client";
import { requireApiUser, isResponse } from "@/lib/session";
import { saveStoreConnection } from "@/lib/stores";

export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const fail = (msg: string) => {
    const r = NextResponse.redirect(new URL(`/dashboard?error=${encodeURIComponent(msg)}`, req.url));
    r.cookies.delete("shopify_oauth_state");
    return r;
  };
  const s = await requireApiUser();
  if (isResponse(s)) return NextResponse.redirect(new URL("/login?next=/dashboard", req.url));

  const shop = normalizeShopDomain(params.get("shop"));
  const code = params.get("code");
  const [savedState, savedShop] = (req.cookies.get("shopify_oauth_state")?.value || "").split(":");
  if (!shop || !code) return fail("Shopify did not send the expected details. Please try connecting again.");
  if (!verifyOAuthHmac(params)) return fail("Shopify's signature did not check out. Please try connecting again.");
  if (!savedState || savedState !== params.get("state") || savedShop !== shop) return fail("That Shopify login expired. Please try connecting again.");

  try {
    const { accessToken, scopes } = await exchangeCodeForAccessToken(shop, code);
    await saveStoreConnection(s.user.id, shop, accessToken, scopes);
    const r = NextResponse.redirect(new URL("/dashboard?shopify_connected=true", req.url));
    r.cookies.delete("shopify_oauth_state");
    return r;
  } catch (err) {
    console.error("Shopify OAuth callback error:", err);
    return fail("Could not finish connecting to Shopify. Please try again.");
  }
}
