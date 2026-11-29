import { redirect } from "next/navigation";
import { DashboardNav } from "@/components/dashboard-nav";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { loadWorkspace } from "@/lib/workspace";
import { DbProvider } from "@/lib/db-context";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/dashboard");
  const workspace = await loadWorkspace(supabase, data.user.id);
  const plan = workspace.subscriptions[0]?.plan || "free";

  return (
    <div className="flex min-h-screen bg-slate-50">
      <DashboardNav shopDomain={workspace.stores.find((s) => s.is_active)?.shop_domain} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b bg-white flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-800">ListKaro Merchant Workspace</h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 capitalize">{plan.replace(/_/g, " ")} plan</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500">
              Signed in as <strong className="text-slate-700">{data.user.email}</strong>
            </span>
            <form action="/auth/signout" method="post">
              <button className="text-xs text-slate-500 underline hover:text-slate-800">Sign out</button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-y-auto">
          <DbProvider value={workspace}>{children}</DbProvider>
        </main>
      </div>
    </div>
  );
}
