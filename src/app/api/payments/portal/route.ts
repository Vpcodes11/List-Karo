import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { billingEnabled, portalUrl } from "@/lib/payments/dodo";

export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { data: row } = await s.supabase.from("subscriptions").select("provider_customer_id").eq("user_id", s.user.id).maybeSingle();
  if (!billingEnabled() || !row?.provider_customer_id) return NextResponse.json({ error: "No billing account yet." }, { status: 400 });
  try {
    const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
    return NextResponse.json({ url: await portalUrl(row.provider_customer_id, `${base}/dashboard/settings`) });
  } catch (e) {
    console.error("portal failed", e);
    return NextResponse.json({ error: "Could not open billing. Please try again." }, { status: 502 });
  }
}
