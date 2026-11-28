import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Refreshes the Supabase session cookie and sends signed-out visitors to /login.
 * API routes also check the user themselves; this is the first line, not the only one.
 */
export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      get: (name: string) => req.cookies.get(name)?.value,
      set: (name: string, value: string, options: any) => {
        req.cookies.set({ name, value, ...options });
        res = NextResponse.next({ request: req });
        res.cookies.set({ name, value, ...options });
      },
      remove: (name: string, options: any) => {
        req.cookies.set({ name, value: "", ...options });
        res = NextResponse.next({ request: req });
        res.cookies.set({ name, value: "", ...options });
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user && (req.nextUrl.pathname.startsWith("/dashboard") || req.nextUrl.pathname.startsWith("/admin"))) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/api/((?!webhooks|health).*)"],
};
