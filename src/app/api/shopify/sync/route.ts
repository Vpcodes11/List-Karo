import { NextRequest, NextResponse } from "next/server";
import { fetchAllShopifyProducts } from "@/lib/shopify/client";
import { decryptToken } from "@/lib/crypto";
import { sendWelcomeEmail } from "@/lib/email/resend";
import { suggestMarketplaceCategoriesWithAI } from "@/lib/ai/provider";
import { requireApiUser, isResponse, getPlan } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;

/** Pulls the user's real Shopify catalogue (up to their plan's product limit) into Supabase. */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const body = await req.json().catch(() => ({}));

  let q = s.supabase.from("stores").select("id, shop_domain, synced_at, is_active").eq("user_id", s.user.id).eq("is_active", true);
  if (body.storeId) q = q.eq("id", body.storeId);
  const { data: stores } = await q.limit(1);
  const store = stores?.[0];
  if (!store) return NextResponse.json({ error: "Connect your Shopify store first." }, { status: 400 });

  // The token columns are read with the service role, only for a store this user owns (checked above).
  const { data: secret } = await createAdminClient().from("stores").select("access_token_encrypted, iv, auth_tag").eq("id", store.id).single();
  if (!secret?.access_token_encrypted || !secret.iv || !secret.auth_tag) return NextResponse.json({ error: "Reconnect your Shopify store." }, { status: 400 });

  try {
    const { productLimit } = await getPlan(s.supabase, s.user.id);
    const accessToken = decryptToken(secret.access_token_encrypted, secret.iv, secret.auth_tag);
    const fetched = await fetchAllShopifyProducts(store.shop_domain, accessToken, productLimit + 1);
    const truncated = fetched.length > productLimit;
    const products = fetched.slice(0, productLimit);

    const { data: existing } = await s.supabase.from("products").select("shopify_product_id, suggested_marketplace_categories").eq("store_id", store.id);
    const known = new Map((existing || []).map((p: any) => [p.shopify_product_id, p.suggested_marketplace_categories]));
    const now = new Date().toISOString();

    const rows = await Promise.all(
      products.map(async (p) => {
        const prev = known.get(p.shopify_product_id);
        return {
          store_id: store.id,
          shopify_product_id: p.shopify_product_id,
          title: p.title,
          description_html: p.description_html,
          vendor: p.vendor,
          product_type: p.product_type,
          tags: p.tags,
          images: p.images,
          metafields: p.metafields || {},
          suggested_marketplace_categories: prev && Object.keys(prev).length ? prev : await suggestMarketplaceCategoriesWithAI(p),
          updated_at: now,
        };
      })
    );

    let synced = 0;
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      const { data: saved, error } = await s.supabase.from("products").upsert(chunk, { onConflict: "store_id,shopify_product_id" }).select("id, shopify_product_id");
      if (error) throw new Error(error.message);
      const idBy = new Map((saved || []).map((r: any) => [r.shopify_product_id, r.id]));
      const variants = products
        .slice(i, i + 50)
        .flatMap((p) =>
          (p.variants || []).map((v) => ({
            product_id: idBy.get(p.shopify_product_id),
            shopify_variant_id: v.shopify_variant_id,
            title: v.title,
            sku: v.sku,
            barcode: v.barcode || null,
            price: v.price,
            compare_at_price: v.compare_at_price ?? null,
            inventory_quantity: v.inventory_quantity,
            options: v.options,
            updated_at: now,
          }))
        )
        .filter((v) => v.product_id);
      if (variants.length) {
        const { error: vErr } = await s.supabase.from("variants").upsert(variants, { onConflict: "product_id,shopify_variant_id" });
        if (vErr) throw new Error(vErr.message);
      }
      synced += saved?.length || 0;
    }

    await s.supabase.from("stores").update({ synced_at: now, updated_at: now }).eq("id", store.id);
    if (!store.synced_at && s.user.email) await sendWelcomeEmail(s.user.email, store.shop_domain).catch(() => {});

    return NextResponse.json({
      success: true,
      count: synced,
      syncedAt: now,
      truncated,
      message: truncated ? `Your plan includes ${productLimit} products. Upgrade to sync the rest of your catalogue.` : undefined,
    });
  } catch (err: any) {
    console.error("Shopify sync error:", err);
    return NextResponse.json({ success: false, error: err?.message?.startsWith("Shopify") ? err.message : "Failed to sync Shopify products" }, { status: 502 });
  }
}
