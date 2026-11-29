import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  await createServerSupabaseClient().auth.signOut();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
