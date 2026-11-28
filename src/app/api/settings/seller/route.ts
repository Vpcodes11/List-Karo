import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";

const FIELDS = ["manufacturerDetails", "packerDetails", "importerDetails", "countryOfOrigin"] as const;

/** Legal-metrology details printed on every listing. */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const body = await req.json().catch(() => ({}));
  const seller: Record<string, string> = {};
  for (const f of FIELDS) seller[f] = String(body[f] ?? "").trim().slice(0, 500);
  const { error } = await s.supabase.from("profiles").update({ seller_details: seller, updated_at: new Date().toISOString() }).eq("id", s.user.id);
  if (error) return NextResponse.json({ error: "Could not save." }, { status: 500 });
  return NextResponse.json({ success: true, seller });
}
