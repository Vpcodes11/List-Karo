"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useDb } from "@/lib/db-context";
import { MARKETPLACE_RULES } from "@/lib/marketplaces/rules";
import type { ImageCheckResult, MarketplaceId } from "@/types";

const MARKETPLACES: MarketplaceId[] = ["amazon", "flipkart", "meesho", "myntra", "jiomart"];
const tone = { compliant: "success", warning: "outline", rejected: "destructive" } as const;

export default function ImageCompliancePage() {
  const db = useDb();
  const [marketplace, setMarketplace] = useState<MarketplaceId>("amazon");
  const [results, setResults] = useState<Record<string, ImageCheckResult[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async (productId: string) => {
    setBusy(productId);
    setError(null);
    const res = await fetch("/api/images/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId, marketplaceId: marketplace }) });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(data.error || "Image check failed.");
    setResults((r) => ({ ...r, [`${productId}:${marketplace}`]: data.imageChecks }));
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Image checks</h1>
          <p className="text-xs text-slate-500">
            Downloads each image and measures its size and the main image&apos;s background (edge pixels). Watermarks and text overlays are flagged for you to check by eye.
          </p>
        </div>
        <select className="rounded-md border px-3 py-2 text-sm bg-white" value={marketplace} onChange={(e) => setMarketplace(e.target.value as MarketplaceId)}>
          {MARKETPLACES.map((m) => <option key={m} value={m}>{MARKETPLACE_RULES[m].name}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!db.products.length && <p className="text-sm text-slate-600">Sync your Shopify catalogue first.</p>}
      {db.products.map((p) => {
        const r = results[`${p.id}:${marketplace}`];
        return (
          <Card key={p.id} className="bg-white">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 truncate">{p.title}</div>
                  <div className="text-xs text-slate-500">{p.images.length} images</div>
                </div>
                <Button size="sm" variant="outline" disabled={busy === p.id || !p.images.length} onClick={() => check(p.id)}>
                  {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : r ? "Check again" : "Check images"}
                </Button>
              </div>
              {r && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {r.map((c) => (
                    <div key={c.imageUrl} className="rounded-lg border p-2 text-xs space-y-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.imageUrl} alt="" className="h-28 w-full object-contain bg-slate-50 rounded" />
                      <div className="flex items-center justify-between">
                        <span>{c.isMainImage ? "Main" : "Gallery"}{c.resolution.width ? ` · ${c.resolution.width}×${c.resolution.height}` : ""}</span>
                        <Badge variant={tone[c.status] as any} className="text-[10px]">{c.status}</Badge>
                      </div>
                      {c.issues.map((i) => <p key={i} className="text-slate-600">{i}</p>)}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
