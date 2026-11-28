"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { ArrowRight, CheckCircle2, DownloadCloud, Image as ImageIcon, Loader2, RefreshCw, Sparkles, Store, AlertTriangle } from "lucide-react";
import { useDb } from "@/lib/db-context";
import { MARKETPLACE_RULES } from "@/lib/marketplaces/rules";
import type { MarketplaceId } from "@/types";

const MARKETPLACES: MarketplaceId[] = ["amazon", "flipkart", "meesho", "myntra", "jiomart"];

function ConnectStore() {
  const router = useRouter();
  const [shop, setShop] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/shopify/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shop, accessToken: token }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error || "Could not connect.");
    router.refresh();
  };

  return (
    <Card className="bg-white">
      <CardHeader>
        <CardTitle className="text-lg">Connect your Shopify store</CardTitle>
        <CardDescription>ListKaro reads your products (read-only) and turns them into marketplace upload files.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={connectToken} className="space-y-3">
          <Input required placeholder="your-store.myshopify.com" value={shop} onChange={(e) => setShop(e.target.value)} />
          <Input required type="password" placeholder="Admin API access token (shpat_…)" value={token} onChange={(e) => setToken(e.target.value)} />
          <p className="text-xs text-slate-500">
            In Shopify admin: Settings → Apps and sales channels → Develop apps → Create an app → Admin API scopes: <code>read_products</code> → Install → copy the Admin API access token.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? "Connecting…" : "Connect with token"}</Button>
            <Button type="button" variant="outline" disabled={!shop} onClick={() => (window.location.href = `/api/auth/shopify/authorize?shop=${encodeURIComponent(shop)}`)}>
              Or log in with Shopify
            </Button>
          </div>
        </form>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}

export default function DashboardOverviewPage() {
  const db = useDb();
  const router = useRouter();
  const params = useSearchParams();
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{ ok: boolean; text: string } | null>(null);
  const store = db.stores.find((s) => s.is_active);
  const urlError = params.get("error");

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch("/api/shopify/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storeId: store?.id }) });
      const data = await res.json();
      if (data.success) {
        setSyncResult({ ok: true, text: `Synced ${data.count} products.${data.message ? " " + data.message : ""}` });
        router.refresh();
      } else setSyncResult({ ok: false, text: data.error || "Sync failed." });
    } catch {
      setSyncResult({ ok: false, text: "Sync failed. Check your connection and try again." });
    } finally {
      setSyncing(false);
    }
  };

  const variants = db.products.reduce((n, p) => n + (p.variants?.length || 0), 0);
  const optimizedProducts = new Set(db.listings.map((l) => l.product_id)).size;
  const stale = db.listings.filter((l) => l.status === "needs_attention").length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {urlError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" /> {urlError}
        </div>
      )}
      {!store ? (
        <ConnectStore />
      ) : (
        <div className="rounded-2xl border bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-6 text-white shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                <Store className="h-3.5 w-3.5" /> Connected store
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight">{store.shop_domain}</h1>
              <p className="mt-1 text-xs text-blue-100">{store.synced_at ? `Last synced ${new Date(store.synced_at).toLocaleString("en-IN")}` : "Not synced yet"}</p>
            </div>
            <Button onClick={handleSync} variant="secondary" className="bg-white text-blue-700 hover:bg-blue-50 font-semibold gap-2" disabled={syncing}>
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span>{syncing ? "Syncing catalogue…" : "Sync catalogue now"}</span>
            </Button>
          </div>
          {syncResult && (
            <div className="mt-4 rounded-xl bg-white/10 p-3 text-xs border border-white/20 flex items-center gap-2">
              {syncResult.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <AlertTriangle className="h-4 w-4 text-amber-300" />}
              <span>{syncResult.text}</span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs">Shopify products synced</CardDescription>
            <CardTitle className="text-2xl font-bold">{db.products.length}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-500">{variants} variants</CardContent>
        </Card>
        <Card className="bg-white">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs">Products with listings</CardDescription>
            <CardTitle className="text-2xl font-bold text-indigo-600">{optimizedProducts} / {db.products.length}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-500">{db.listings.length} marketplace listings</CardContent>
        </Card>
        <Card className="bg-white">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs">Export files generated</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600">{db.exports.length}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-500">Amazon, Flipkart, Meesho, Myntra, JioMart</CardContent>
        </Card>
        <Card className="bg-white">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs">Listings needing attention</CardDescription>
            <CardTitle className={`text-2xl font-bold ${stale ? "text-amber-600" : ""}`}>{stale}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-xs text-slate-500">Missing fields or changed in Shopify</CardContent>
        </Card>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Marketplace readiness</h2>
            <p className="text-xs text-slate-500">Listings that pass each marketplace&apos;s required-field checks.</p>
          </div>
          <Link href="/dashboard/optimizer">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs"><Sparkles className="h-3.5 w-3.5 text-blue-600" /> Bulk optimize</Button>
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {MARKETPLACES.map((m) => {
            const ls = db.listings.filter((l) => l.marketplace_id === m);
            const ready = ls.filter((l) => l.status === "valid" || l.status === "exported").length;
            return (
              <Card key={m} className="bg-white">
                <CardHeader className="p-4 pb-2">
                  <span className="font-bold text-slate-800 text-sm">{MARKETPLACE_RULES[m].name}</span>
                  <div className="text-xs text-slate-500 mt-1">Title max {MARKETPLACE_RULES[m].titleMaxLength} chars</div>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <div className="text-lg font-bold text-slate-800">{ready} ready</div>
                  <div className="text-[11px] text-slate-500 mt-1">{ls.length - ready} need attention · {db.products.length - ls.length} not started</div>
                  <Link href="/dashboard/exports" className="mt-3 block">
                    <Button size="sm" variant="outline" className="w-full text-xs h-8 gap-1" disabled={!ready}><DownloadCloud className="h-3 w-3" /> Export</Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { href: "/dashboard/products", icon: Sparkles, title: "AI listing writer", text: "Rewrite each product for each marketplace from your Shopify data. Review HSN/GST suggestions before you upload.", cta: "Open catalogue" },
          { href: "/dashboard/images", icon: ImageIcon, title: "Image checks", text: "Measures image size and main-image background against each marketplace's rules.", cta: "Check images" },
          { href: "/dashboard/settings", icon: Store, title: "Seller details", text: "Manufacturer, packer and country of origin are required on every listing. Set them once.", cta: "Open settings" },
        ].map((c) => (
          <div key={c.href} className="rounded-xl border bg-white p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-blue-600 font-bold text-sm"><c.icon className="h-4 w-4" /> {c.title}</div>
            <p className="text-xs text-slate-600 leading-relaxed">{c.text}</p>
            <Link href={c.href}><Button size="sm" variant="outline" className="text-xs gap-1.5 w-full">{c.cta} <ArrowRight className="h-3.5 w-3.5" /></Button></Link>
          </div>
        ))}
      </div>
    </div>
  );
}
