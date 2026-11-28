import { NextRequest, NextResponse } from "next/server";
import { verifyShopifyHmac } from "@/lib/crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeShopDomain } from "@/lib/shopify/client";

/**
 * Shopify webhooks (app/uninstalled, products/update and the three mandatory privacy topics).
 * Every request must carry a valid HMAC from the app secret; there is no bypass.
 */
export async function POST(req: NextRequest, { params }: { params: { topic: string } }) {
  const rawBody = await req.text();
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_CLIENT_SECRET || "";
  if (!secret || !verifyShopifyHmac(rawBody, req.headers.get("x-shopify-hmac-sha256") || "", secret)) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 401 });
  }
  const shop = normalizeShopDomain(req.headers.get("x-shopify-shop-domain"));
  let payload: any = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  if (!shop) return NextResponse.json({ success: true });

  const admin = createAdminClient();
  const { data: store } = await admin.from("stores").select("id").eq("shop_domain", shop).maybeSingle();
  const now = new Date().toISOString();

  switch (params.topic) {
    case "app-uninstalled":
      if (store) await admin.from("stores").update({ is_active: false, access_token_encrypted: null, iv: null, auth_tag: null, updated_at: now }).eq("id", store.id);
      break;

    case "customers-data-request":
    case "customers-redact":
      // ListKaro stores products only, never Shopify customer data, so there is nothing to return or erase.
      break;

    case "shop-redact":
      if (store) await admin.from("stores").delete().eq("id", store.id); // products, variants and listings cascade
      break;

    case "products-update": {
      if (!store || !payload.id) break;
      const { data: product } = await admin
        .from("products")
        .update({
          title: payload.title,
          description_html: payload.body_html || "",
          vendor: payload.vendor || "",
          product_type: payload.product_type || "",
          tags: typeof payload.tags === "string" ? payload.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
          updated_at: now,
        })
        .eq("store_id", store.id)
        .eq("shopify_product_id", `gid://shopify/Product/${payload.id}`)
        .select("id")
        .maybeSingle();
      if (!product) break;
      for (const v of payload.variants || []) {
        await admin
          .from("variants")
          .update({ price: Number(v.price) || 0, compare_at_price: v.compare_at_price ? Number(v.compare_at_price) : null, inventory_quantity: v.inventory_quantity ?? 0, sku: v.sku || "", updated_at: now })
          .eq("product_id", product.id)
          .eq("shopify_variant_id", `gid://shopify/ProductVariant/${v.id}`);
      }
      // Files already uploaded to marketplaces are now out of date.
      await admin.from("product_listings").update({ status: "needs_attention", updated_at: now }).eq("product_id", product.id).eq("status", "exported");
      break;
    }
  }
  return NextResponse.json({ success: true });
}
