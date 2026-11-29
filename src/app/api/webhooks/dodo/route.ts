import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyDoneForYou, applySubscription, verifyWebhook, type DodoPayment, type DodoSubscription } from "@/lib/payments/dodo";

/** Dodo Payments webhook (Standard Webhooks signatures). Subscribe it to payment.succeeded and all subscription.* events. */
export async function POST(req: Request) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 500 });
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers, secret)) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  const admin = createAdminClient();
  const webhookId = req.headers.get("webhook-id") || "";
  if (webhookId) {
    const { data } = await admin.from("webhook_events").select("id").eq("id", webhookId).maybeSingle();
    if (data) return NextResponse.json({ received: true, duplicate: true });
  }
  const event = JSON.parse(raw) as { type?: string; data?: any };
  let outcome = "ignored";
  if (event.type === "payment.succeeded" && event.data && !event.data.subscription_id && event.data.metadata?.user_id) {
    outcome = await applyDoneForYou(event.data.metadata.user_id, event.data as DodoPayment);
  } else if (event.type?.startsWith("subscription.") && event.data?.subscription_id) {
    const sub = event.data as DodoSubscription;
    let userId = sub.metadata?.user_id;
    if (!userId) {
      const { data } = await admin.from("subscriptions").select("user_id").eq("provider_sub_id", sub.subscription_id).maybeSingle();
      userId = data?.user_id;
    }
    if (userId) outcome = await applySubscription(userId, sub);
  }
  if (webhookId) await admin.from("webhook_events").insert({ id: webhookId, type: event.type || "unknown" });
  return NextResponse.json({ received: true, outcome });
}
