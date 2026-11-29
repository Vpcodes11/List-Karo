import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { MarketplaceId } from "@/types";
import { sendExportFinishedEmail } from "@/lib/email/resend";
import { MARKETPLACE_RULES } from "@/lib/marketplaces/rules";
import { requireApiUser, isResponse } from "@/lib/session";
import { buildExport } from "@/lib/exports";
import { MARKETPLACES } from "@/lib/listings";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { marketplaceId, productIds } = await req.json().catch(() => ({}));
  if (!MARKETPLACES.includes(marketplaceId)) return NextResponse.json({ error: "marketplaceId is required" }, { status: 400 });
  try {
    const built = await buildExport(s.supabase, marketplaceId as MarketplaceId, undefined, productIds);
    if (!built) return NextResponse.json({ error: `No optimized listings found for ${MARKETPLACE_RULES[marketplaceId as MarketplaceId].name}. Optimize listings first.` }, { status: 400 });

    const id = crypto.randomUUID();
    const fileUrl = `/api/exports/download?id=${id}`;
    const listingIds = built.items.map((i) => i.listing.id);
    const now = new Date().toISOString();
    const { data: record, error } = await s.supabase
      .from("exports")
      .insert({ id, user_id: s.user.id, marketplace_id: marketplaceId, file_name: built.file.fileName, file_format: built.file.format, file_url: fileUrl, items_count: built.file.rowCount, listing_ids: listingIds })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await s.supabase.from("product_listings").update({ status: "exported", exported_at: now }).in("id", listingIds);

    if (s.user.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
      await sendExportFinishedEmail(s.user.email, MARKETPLACE_RULES[marketplaceId as MarketplaceId].name, `${appUrl}${fileUrl}`, built.file.rowCount).catch(() => {});
    }
    return NextResponse.json({ success: true, export: record, downloadUrl: fileUrl, fileName: built.file.fileName, rowCount: built.file.rowCount });
  } catch (err) {
    console.error("Export error:", err);
    return NextResponse.json({ error: "Bulk export generation failed" }, { status: 500 });
  }
}
