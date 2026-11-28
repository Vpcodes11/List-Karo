import { NextResponse } from "next/server";
import { requireApiAdmin, isResponse } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const s = await requireApiAdmin();
  if (isResponse(s)) return s;
  const admin = createAdminClient();
  const count = async (table: string) => (await admin.from(table).select("*", { count: "exact", head: true })).count || 0;
  const [totalUsers, totalStores, totalProducts, totalOptimizedListings, totalExports, subs] = await Promise.all([
    count("profiles"),
    count("stores"),
    count("products"),
    count("product_listings"),
    count("exports"),
    admin.from("subscriptions").select("plan, status"),
  ]);
  const paid = (subs.data || []).filter((x: any) => x.plan !== "free" && x.status === "active");
  // Revenue is in the Dodo Payments dashboard; this only counts paying accounts.
  return NextResponse.json({ success: true, stats: { totalUsers, totalStores, totalProducts, totalOptimizedListings, totalExports, activeSubscriptions: paid.length } });
}
