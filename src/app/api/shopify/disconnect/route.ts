import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";

/** Removes the store, its synced products and listings (RLS: own stores only). */
export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { storeId } = await req.json().catch(() => ({}));
  const { error } = await s.supabase.from("stores").delete().eq("id", storeId).eq("user_id", s.user.id);
  if (error) return NextResponse.json({ error: "Could not disconnect." }, { status: 500 });
  return NextResponse.json({ success: true });
}
