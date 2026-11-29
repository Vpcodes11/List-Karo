import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { applySubscription, billingEnabled, getSubscription, tagSubscription } from "@/lib/payments/dodo";

/** Dodo sends the buyer here with ?subscription_id=…; the subscription is re-read from Dodo before use. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const to = (q: string) => NextResponse.redirect(new URL(`/dashboard/settings?billing=${q}`, url.origin), 303);
  const { data } = await createServerSupabaseClient().auth.getUser();
  if (!data.user) return NextResponse.redirect(new URL("/login?next=/dashboard/settings", url.origin), 303);
  const id = url.searchParams.get("subscription_id");
  if (!id || !billingEnabled()) return to("pending");
  try {
    const sub = await getSubscription(id);
    const tagged = sub.metadata?.user_id;
    const owns = tagged ? tagged === data.user.id : sub.customer?.email?.toLowerCase() === data.user.email?.toLowerCase();
    if (!owns) return to("error");
    await applySubscription(data.user.id, sub);
    if (!tagged) await tagSubscription(sub.subscription_id, { user_id: data.user.id }).catch(() => {});
    return to("success");
  } catch (e) {
    console.error("payment return failed", e);
    return to("pending");
  }
}
