import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DbProvider } from "@/lib/db-context";
import { mapProduct } from "@/lib/workspace";

export const dynamic = "force-dynamic";

/** Admins only (profiles.role = 'admin', set by you in the Supabase SQL editor). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/admin");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (me?.role !== "admin") notFound();

  const admin = createAdminClient();
  const [users, stores, products, listings, exportsRes, templates, rules, subs] = await Promise.all([
    admin.from("profiles").select("*"),
    admin.from("stores").select("id, user_id, shop_domain, scopes, is_active, synced_at, created_at, updated_at"),
    admin.from("products").select("id, store_id, shopify_product_id, title, vendor, product_type, created_at, updated_at").limit(1000),
    admin.from("product_listings").select("id, product_id, marketplace_id, status").limit(5000),
    admin.from("exports").select("*").order("created_at", { ascending: false }).limit(500),
    admin.from("marketplace_templates").select("*"),
    admin.from("pricing_rules").select("*"),
    admin.from("subscriptions").select("*"),
  ]);
  const workspace = {
    users: (users.data || []) as any,
    stores: (stores.data || []) as any,
    products: (products.data || []).map(mapProduct),
    listings: (listings.data || []) as any,
    exports: (exportsRes.data || []) as any,
    templates: (templates.data || []).map((t: any) => ({ ...t, file_format: t.file_format || "xlsx" })),
    pricingRules: (rules.data || []).map((r: any) => ({ ...r, commission_percent: Number(r.commission_percent), fixed_fee: Number(r.fixed_fee), shipping_fee: Number(r.shipping_fee), marketplace_gst_percent: Number(r.marketplace_gst_percent) })),
    subscriptions: (subs.data || []) as any,
  };
  return <DbProvider value={workspace}>{children}</DbProvider>;
}
