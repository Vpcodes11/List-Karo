import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin, isResponse } from "@/lib/session";

export async function GET() {
  const s = await requireApiAdmin();
  if (isResponse(s)) return s;
  const { data } = await s.supabase.from("marketplace_templates").select("*").order("marketplace_id");
  return NextResponse.json({ success: true, templates: data || [] });
}

/** Upload-template column mappings (RLS: admins only). */
export async function POST(req: NextRequest) {
  const s = await requireApiAdmin();
  if (isResponse(s)) return s;
  const { id, marketplace_id, category, version, field_mapping } = await req.json().catch(() => ({}));
  if (field_mapping && (typeof field_mapping !== "object" || Array.isArray(field_mapping))) return NextResponse.json({ error: "field_mapping must be an object" }, { status: 400 });
  const now = new Date().toISOString();
  const q = id
    ? s.supabase.from("marketplace_templates").update({ ...(category && { category }), ...(version && { version }), ...(field_mapping && { field_mapping }), updated_at: now }).eq("id", id)
    : s.supabase.from("marketplace_templates").insert({ marketplace_id, category: category || "All", version: version || "v1.0", field_mapping: field_mapping || {}, is_active: true });
  const { data, error } = await q.select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true, template: data });
}
