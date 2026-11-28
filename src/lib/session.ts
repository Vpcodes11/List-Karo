import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type Session = { supabase: SupabaseClient; user: User };

/** For API routes: the signed-in user and an RLS-scoped client, or a 401 response. */
export async function requireApiUser(): Promise<Session | NextResponse> {
  const supabase = createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return { supabase, user: data.user };
}

export const isResponse = (x: unknown): x is NextResponse => x instanceof NextResponse;

/** The user's plan row (created by the signup trigger). */
export async function getPlan(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("subscriptions").select("*").eq("user_id", userId).maybeSingle();
  const active = data && (data.status === "active" || data.status === "past_due");
  return { plan: (active ? data.plan : "free") as string, productLimit: active ? Number(data.product_limit) : 10, row: data };
}
