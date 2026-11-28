import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Liveness + config check. Details only with ?key=HEALTH_KEY so config isn't public. */
export async function GET(req: NextRequest) {
  let database = false;
  try {
    const { error } = await createAdminClient().from("marketplaces").select("id", { head: true, count: "exact" });
    database = !error;
  } catch {}
  const ok = database;
  const key = process.env.HEALTH_KEY;
  if (!key || new URL(req.url).searchParams.get("key") !== key) return NextResponse.json({ ok }, { status: ok ? 200 : 503 });
  const has = (k: string) => Boolean(process.env[k]);
  return NextResponse.json(
    {
      ok,
      database,
      ai: has("ANTHROPIC_API_KEY") || has("OPENAI_API_KEY"),
      encryption: has("ENCRYPTION_KEY"),
      shopifyOAuth: has("SHOPIFY_CLIENT_ID") && has("SHOPIFY_CLIENT_SECRET"),
      billing: has("DODO_PAYMENTS_API_KEY") && has("DODO_PAYMENTS_WEBHOOK_KEY"),
      email: has("RESEND_API_KEY"),
    },
    { status: ok ? 200 : 503 }
  );
}
