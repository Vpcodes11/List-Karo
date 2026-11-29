import { SubscriptionPlan } from "@/types";

/** Plans and limits (client-safe). Checkout lives in dodo.ts. */
export interface PlanDetails {
  id: SubscriptionPlan;
  name: string;
  priceINR: number;
  priceUSD: number;
  productLimit: number;
  marketplacesAllowed: number; // 1 or 5
  features: string[];
}

export const PLANS: Record<SubscriptionPlan, PlanDetails> = {
  free: {
    id: "free",
    name: "Free",
    priceINR: 0,
    priceUSD: 0,
    productLimit: 10,
    marketplacesAllowed: 1,
    features: [
      "10 products sync",
      "1 Indian marketplace (Amazon or Flipkart)",
      "Basic AI listing optimizer",
      "XLSX / CSV bulk export",
      "Standard email support",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    priceINR: 999,
    priceUSD: 14,
    productLimit: 200,
    marketplacesAllowed: 5,
    features: [
      "200 products sync",
      "All 5 Indian marketplaces (Amazon, Flipkart, Meesho, Myntra, JioMart)",
      "Automated HSN code & GST suggestions",
      "Vision AI image compliance checker",
      "Real-time pricing & fee calculator",
      "Editable template mappings",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceINR: 2999,
    priceUSD: 39,
    productLimit: 2000,
    marketplacesAllowed: 5,
    features: [
      "2,000 products sync",
      "All 5 Indian marketplaces",
      "1-Click bulk re-optimization",
      "Real-time inventory sync & price alerts",
      "Custom marketplace template builder",
      "Priority WhatsApp & Slack support",
      "Ready for direct API publishing",
    ],
  },
  done_for_you: {
    id: "done_for_you",
    name: "Done-For-You Onboarding",
    priceINR: 9999,
    priceUSD: 149,
    productLimit: 5000,
    marketplacesAllowed: 5,
    features: [
      "Dedicated account manager",
      "End-to-end marketplace account setup & brand registry",
      "Complete catalog review and category mapping",
      "We fix upload errors until your first bulk upload is accepted",
      "Includes 3 months of Pro plan",
    ],
  },
};
