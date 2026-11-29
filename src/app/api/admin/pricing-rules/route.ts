import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin, isResponse } from "@/lib/session";

export async function GET() {
  const s = await requireApiAdmin();
  if (isResponse(s)) return s;
  const { data } = await s.supabase.from("pricing_rules").select("*").order("marketplace_id");
  return NextResponse.json({ success: true, pricingRules: data || [] });
}

/** Marketplace fee assumptions used by the price calculator (RLS: admins only). */
export async function POST(req: NextRequest) {
  const s = await requireApiAdmin();
  if (isResponse(s)) return s;
  const b = await req.json().catch(() => ({}));
  const n = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(v));
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const k of ["commission_percent", "fixed_fee", "shipping_fee", "marketplace_gst_percent"]) {
    const v = n(b[k]);
    if (v !== undefined) {
      if (!Number.isFinite(v) || v < 0) return NextResponse.json({ error: `${k} must be a positive number` }, { status: 400 });
      patch[k] = v;
    }
  }
  let q = s.supabase.from("pricing_rules").update(patch);
  q = b.id ? q.eq("id", b.id) : q.eq("marketplace_id", b.marketplace_id).eq("is_default", true);
  const { data, error } = await q.select();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Pricing rule not found" }, { status: 404 });
  return NextResponse.json({ success: true, rule: data[0] });
}
