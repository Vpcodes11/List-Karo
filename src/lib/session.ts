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
  // One-time Done-For-You access (no subscription id) ends at current_period_end.
  const lapsed = data && !data.provider_sub_id && data.plan !== "free" && new Date(data.current_period_end).getTime() < Date.now();
  const active = data && !lapsed && (data.status === "active" || data.status === "past_due");
  return { plan: (active ? data.plan : "free") as string, productLimit: active ? Number(data.product_limit) : 10, row: data };
}

/** For admin API routes: the signed-in user must have role = 'admin' (set in the SQL editor). */
export async function requireApiAdmin(): Promise<Session | NextResponse> {
  const s = await requireApiUser();
  if (isResponse(s)) return s;
  const { data } = await s.supabase.from("profiles").select("role").eq("id", s.user.id).maybeSingle();
  if (data?.role !== "admin") return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return s;
}
