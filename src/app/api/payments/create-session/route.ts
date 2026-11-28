import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { billingEnabled, changePlan, createCheckout, productId } from "@/lib/payments/dodo";
import type { SubscriptionPlan } from "@/types";

/** Starts a Dodo checkout (or switches an existing subscription). Access changes only after payment. */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { planId, currency } = await req.json().catch(() => ({}));
  const plan = planId as SubscriptionPlan;
  if (!["starter", "pro", "done_for_you"].includes(plan)) return NextResponse.json({ error: "Choose a paid plan." }, { status: 400 });
  const cur = currency === "USD" ? "USD" : "INR";
  const pid = productId(plan, cur);
  if (!billingEnabled() || !pid) return NextResponse.json({ error: "Payments are not switched on yet." }, { status: 503 });
  try {
    const { data: row } = await s.supabase.from("subscriptions").select("*").eq("user_id", s.user.id).maybeSingle();
    if (plan !== "done_for_you" && row?.provider_sub_id && row.plan !== "free") {
      await changePlan(row.provider_sub_id, pid);
      return NextResponse.json({ success: true, changed: true, message: "Plan change requested. It applies once the payment for the difference is confirmed." });
    }
    const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
    const checkoutUrl = await createCheckout({ productId: pid, email: s.user.email!, userId: s.user.id, plan, returnUrl: `${base}/api/payments/return` });
    return NextResponse.json({ success: true, checkoutUrl });
  } catch (e) {
    console.error("checkout failed", e);
    return NextResponse.json({ error: "We could not open the checkout. Please try again." }, { status: 502 });
  }
}
