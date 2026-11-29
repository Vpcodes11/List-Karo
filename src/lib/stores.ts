import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptToken } from "@/lib/crypto";

/**
 * Saves a Shopify connection for a user. A shop belongs to one account; when a different
 * account proves access to the same shop (OAuth or a valid token), the old connection and
 * its synced products are removed so nothing leaks between accounts.
 */
export async function saveStoreConnection(userId: string, shopDomain: string, accessToken: string, scopes: string) {
  const admin = createAdminClient();
  const { encryptedData, iv, authTag } = encryptToken(accessToken);
  const { data: existing } = await admin.from("stores").select("id, user_id").eq("shop_domain", shopDomain).maybeSingle();
  if (existing && existing.user_id !== userId) await admin.from("stores").delete().eq("id", existing.id);
  const row = { user_id: userId, shop_domain: shopDomain, access_token_encrypted: encryptedData, iv, auth_tag: authTag, scopes, is_active: true, updated_at: new Date().toISOString() };
  const { data, error } = await admin.from("stores").upsert(row, { onConflict: "shop_domain" }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}
