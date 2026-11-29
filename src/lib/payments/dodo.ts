import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS } from "./service";
import type { SubscriptionPlan } from "@/types";
export { verifyWebhook } from "./webhook-signature";

/**
 * Dodo Payments subscriptions (merchant of record: INR + USD, GST/VAT, payouts in India).
 * Product IDs from the Dodo dashboard:
 *   DODO_PRODUCT_STARTER_INR / _USD, DODO_PRODUCT_PRO_INR / _USD, DODO_PRODUCT_DONE_FOR_YOU_INR / _USD
 */
const PAID: SubscriptionPlan[] = ["starter", "pro", "done_for_you"];
const apiBase = () =>
  process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";

export const billingEnabled = () => Boolean(process.env.DODO_PAYMENTS_API_KEY);
export const productId = (plan: SubscriptionPlan, currency: "INR" | "USD") =>
  process.env[`DODO_PRODUCT_${plan.toUpperCase()}_${currency}`] || undefined;

export function planForProduct(id: string | null | undefined): SubscriptionPlan | null {
  if (!id) return null;
  for (const plan of PAID) if (productId(plan, "INR") === id || productId(plan, "USD") === id) return plan;
  return null;
}

async function dodo<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`, ...(init.headers || {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Dodo ${init.method || "GET"} ${path} failed: ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export type DodoSubscription = {
  subscription_id: string;
  product_id: string;
  status: string;
  customer: { customer_id: string; email: string };
  metadata?: Record<string, string>;
  next_billing_date?: string;
};

export async function createCheckout(o: { productId: string; email: string; userId: string; plan: SubscriptionPlan; returnUrl: string }) {
  const res = await dodo<{ checkout_url: string }>("/checkouts", {
    method: "POST",
    body: JSON.stringify({
      product_cart: [{ product_id: o.productId, quantity: 1 }],
      customer: { email: o.email },
      metadata: { user_id: o.userId, plan: o.plan },
      return_url: o.returnUrl,
    }),
  });
  return res.checkout_url;
}

export const getSubscription = (id: string) => dodo<DodoSubscription>(`/subscriptions/${encodeURIComponent(id)}`);
export const tagSubscription = (id: string, metadata: Record<string, string>) =>
  dodo(`/subscriptions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ metadata }) });
export const changePlan = (id: string, pid: string) =>
  dodo(`/subscriptions/${encodeURIComponent(id)}/change-plan`, {
    method: "POST",
    body: JSON.stringify({ product_id: pid, quantity: 1, proration_billing_mode: "prorated_immediately", on_payment_failure: "prevent_change" }),
  });
export async function portalUrl(customerId: string, returnUrl: string) {
  const res = await dodo<{ link: string }>(`/customers/${encodeURIComponent(customerId)}/customer-portal/session?return_url=${encodeURIComponent(returnUrl)}`, { method: "POST" });
  return res.link;
}

const keeps = (s: string) => s === "active" || s === "past_due";

/** Writes the subscription's state onto the user's single subscriptions row (service role). */
export async function applySubscription(userId: string, sub: DodoSubscription): Promise<"updated" | "ignored"> {
  const admin = createAdminClient();
  const { data: row } = await admin.from("subscriptions").select("*").eq("user_id", userId).maybeSingle();
  if (row?.provider_sub_id && row.provider_sub_id !== sub.subscription_id && !keeps(sub.status)) return "ignored";
  const plan = planForProduct(sub.product_id);
  const active = keeps(sub.status) && plan;
  const terminal = ["cancelled", "expired", "failed"].includes(sub.status);
  const next = {
    user_id: userId,
    plan: active ? plan : "free",
    status: active ? (sub.status === "past_due" ? "past_due" : "active") : "active",
    provider: "dodo",
    provider_sub_id: terminal ? null : sub.subscription_id,
    provider_customer_id: sub.customer?.customer_id ?? row?.provider_customer_id ?? null,
    provider_status: sub.status,
    product_limit: PLANS[(active ? plan : "free") as SubscriptionPlan].productLimit,
    current_period_end: sub.next_billing_date || new Date(Date.now() + 30 * 86400000).toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("subscriptions").upsert(next, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return "updated";
}

export type DodoPayment = {
  payment_id: string;
  status?: string | null;
  subscription_id?: string | null;
  customer: { customer_id: string; email: string };
  metadata?: Record<string, string>;
  product_cart?: Array<{ product_id: string }> | null;
};

/**
 * Done-For-You is a one-time purchase (you deliver the onboarding by hand; see the Dodo dashboard for
 * new orders). It gives the account 90 days of Done-For-You limits ("includes 3 months of Pro"), unless
 * the account already has an active paid subscription, which is left untouched.
 */
export async function applyDoneForYou(userId: string, p: DodoPayment): Promise<"granted" | "ignored"> {
  if (p.subscription_id || (p.status && p.status !== "succeeded")) return "ignored";
  if (planForProduct(p.product_cart?.[0]?.product_id) !== "done_for_you" && p.metadata?.plan !== "done_for_you") return "ignored";
  const admin = createAdminClient();
  const { data: row } = await admin.from("subscriptions").select("plan, status, provider_sub_id").eq("user_id", userId).maybeSingle();
  if (row?.provider_sub_id && row.plan !== "free" && (row.status === "active" || row.status === "past_due")) return "ignored";
  await admin.from("subscriptions").upsert(
    {
      user_id: userId,
      plan: "done_for_you",
      status: "active",
      provider: "dodo",
      provider_sub_id: null,
      provider_customer_id: p.customer.customer_id,
      provider_status: "one_time",
      product_limit: 5000,
      current_period_end: new Date(Date.now() + 90 * 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  return "granted";
}
