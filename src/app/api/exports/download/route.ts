import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, isResponse } from "@/lib/session";
import { buildExport, contentTypeFor } from "@/lib/exports";

/** Rebuilds the file from the listings it contained (no file storage needed; edits since are included). */
export async function GET(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent("/dashboard/exports")}`, req.url));
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Export ID is required", { status: 400 });
  const { data: record } = await s.supabase.from("exports").select("*").eq("id", id).eq("user_id", s.user.id).maybeSingle();
  if (!record) return new NextResponse("Export not found", { status: 404 });
  const built = await buildExport(s.supabase, record.marketplace_id, record.listing_ids as string[]);
  if (!built) return new NextResponse("The listings in this export were deleted. Please generate a new export.", { status: 410 });
  await s.supabase.from("exports").update({ download_count: (record.download_count || 0) + 1 }).eq("id", id);
  return new NextResponse(new Uint8Array(built.file.buffer), {
    status: 200,
    headers: { "Content-Type": contentTypeFor(built.file.format), "Content-Disposition": `attachment; filename="${built.file.fileName}"`, "Cache-Control": "private, no-store" },
  });
}
