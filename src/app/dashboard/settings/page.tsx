"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { useDb } from "@/lib/db-context";
import { PLANS } from "@/lib/payments/service";

export default function SettingsPage() {
  const db = useDb();
  const router = useRouter();
  const profile: any = db.users[0] || {};
  const store = db.stores.find((s) => s.is_active);
  const sub: any = db.subscriptions[0];
  const plan = PLANS[(sub?.plan || "free") as keyof typeof PLANS];

  const [seller, setSeller] = useState({
    manufacturerDetails: profile.seller_details?.manufacturerDetails || "",
    packerDetails: profile.seller_details?.packerDetails || "",
    importerDetails: profile.seller_details?.importerDetails || "",
    countryOfOrigin: profile.seller_details?.countryOfOrigin || "",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saveSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/settings/seller", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(seller) });
    setBusy(false);
    setMsg(res.ok ? "Saved. New listings will use these details." : "Could not save. Please try again.");
    if (res.ok) router.refresh();
  };

  const openPortal = async () => {
    const res = await fetch("/api/payments/portal", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.url) window.location.href = data.url;
    else alert(data.error || "Could not open billing.");
  };

  const disconnect = async () => {
    if (!store || !confirm(`Disconnect ${store.shop_domain}? Synced products and their listings will be deleted from ListKaro.`)) return;
    await fetch("/api/shopify/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storeId: store.id }) });
    router.refresh();
  };

  const field = (key: keyof typeof seller, label: string, placeholder: string) => (
    <div>
      <label className="text-xs font-semibold text-slate-600 block mb-1">{label}</label>
      <Input value={seller[key]} placeholder={placeholder} onChange={(e) => setSeller({ ...seller, [key]: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-12">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>

      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-base">Seller details</CardTitle>
          <CardDescription>Indian marketplaces require these on every listing (Legal Metrology). They are copied into your listings exactly as written.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveSeller} className="space-y-3">
            {field("manufacturerDetails", "Manufacturer name and address", "Acme Textiles Pvt Ltd, Plot 12, MIDC, Pune 411019")}
            {field("packerDetails", "Packer name and address", "Same as manufacturer, or the packer's name and address")}
            {field("importerDetails", "Importer name and address (imported goods only)", "Leave empty if made in India")}
            {field("countryOfOrigin", "Country of origin", "India")}
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save seller details"}</Button>
            {msg && <p className="text-xs text-slate-600">{msg}</p>}
          </form>
        </CardContent>
      </Card>

      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-base">Shopify store</CardTitle>
          <CardDescription>Your access token is stored encrypted (AES-256-GCM) and used read-only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {store ? (
            <>
              <p><span className="font-mono">{store.shop_domain}</span> · scopes: <span className="font-mono text-xs">{store.scopes}</span></p>
              <p className="text-xs text-slate-500">{store.synced_at ? `Last synced ${new Date(store.synced_at).toLocaleString("en-IN")}` : "Not synced yet"}</p>
              <Button variant="outline" onClick={disconnect}>Disconnect store</Button>
            </>
          ) : (
            <p>No store connected. <Link className="underline" href="/dashboard">Connect one on the dashboard</Link>.</p>
          )}
        </CardContent>
      </Card>

      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-base">Plan and billing</CardTitle>
          <CardDescription>
            {plan?.name || "Free"} plan · up to {sub?.product_limit ?? 10} products
            {sub?.status && sub.status !== "active" ? ` · ${sub.status.replace("_", " ")}` : ""}
            {sub?.plan !== "free" && sub?.current_period_end ? ` · renews ${new Date(sub.current_period_end).toLocaleDateString("en-IN")}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Link href="/pricing"><Button>{sub?.plan && sub.plan !== "free" ? "Change plan" : "Upgrade"}</Button></Link>
          {sub?.provider_customer_id && <Button variant="outline" onClick={openPortal}>Manage billing and invoices</Button>}
        </CardContent>
      </Card>

      <form action="/auth/signout" method="post" className="text-xs text-slate-500">
        Signed in as {profile.email}. <button type="submit" className="underline">Sign out</button>
      </form>
    </div>
  );
}
