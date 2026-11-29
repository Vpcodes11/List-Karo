"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Loader2, RefreshCw } from "lucide-react";
import { useDb } from "@/lib/db-context";
import { formatINR } from "@/lib/utils";

export default function InventorySyncPage() {
  const db = useDb();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const store = db.stores.find((s) => s.is_active);
  const variants = db.products.flatMap((p) => (p.variants || []).map((v) => ({ p, v })));
  const flagged = db.listings.filter((l) => l.status === "needs_attention");

  const sync = async () => {
    setBusy(true);
    const res = await fetch("/api/shopify/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(data.success ? `Refreshed ${data.count} products from Shopify.` : data.error || "Sync failed.");
    router.refresh();
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock and price</h1>
          <p className="text-xs text-slate-500">
            Stock and prices as of your last Shopify sync{store?.synced_at ? ` (${new Date(store.synced_at).toLocaleString("en-IN")})` : ""}. After a change, download a fresh export and re-upload it on the marketplace.
          </p>
        </div>
        <Button onClick={sync} disabled={busy || !store} className="gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh from Shopify
        </Button>
      </div>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}

      <Card className="bg-white">
        <CardHeader className="p-4">
          <CardTitle className="text-base">Listings needing attention: {flagged.length}</CardTitle>
          <CardDescription>Changed in Shopify after export, or missing required fields.</CardDescription>
        </CardHeader>
        {flagged.length > 0 && (
          <CardContent className="p-4 pt-0 text-sm space-y-1">
            {flagged.slice(0, 50).map((l) => {
              const p = db.products.find((x) => x.id === l.product_id);
              return (
                <div key={l.id}>
                  <Link className="underline" href={`/dashboard/products/${l.product_id}`}>{p?.title || "Product"}</Link> · {l.marketplace_id}
                </div>
              );
            })}
          </CardContent>
        )}
      </Card>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b bg-slate-50 text-slate-600 font-semibold">
              <th className="py-2 px-3">Product</th><th className="py-2 px-3">Variant</th><th className="py-2 px-3">SKU</th><th className="py-2 px-3 text-right">Price</th><th className="py-2 px-3 text-right">Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {variants.map(({ p, v }) => (
              <tr key={v.id}>
                <td className="py-2 px-3">{p.title}</td>
                <td className="py-2 px-3">{v.title}</td>
                <td className="py-2 px-3 font-mono">{v.sku || <span className="text-amber-600">missing</span>}</td>
                <td className="py-2 px-3 text-right">{formatINR(v.price)}</td>
                <td className={`py-2 px-3 text-right ${v.inventory_quantity <= 0 ? "text-red-600 font-semibold" : ""}`}>{v.inventory_quantity}</td>
              </tr>
            ))}
            {!variants.length && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No products synced yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
