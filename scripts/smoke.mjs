// Post-deploy smoke test: node scripts/smoke.mjs https://your-domain
// Checks the public surface without signing in: pages load, private routes refuse anonymous
// requests, and webhooks refuse unsigned payloads.
const BASE = (process.argv[2] || process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const req = (path, init = {}) => fetch(BASE + path, { redirect: "manual", ...init });

await check("home page", async () => expect((await req("/")).status === 200, "not 200"));
await check("pricing page", async () => expect((await req("/pricing")).status === 200, "not 200"));
await check("login page", async () => expect((await req("/login")).status === 200, "not 200"));
await check("dashboard redirects to login", async () => {
  const r = await req("/dashboard");
  expect([302, 307].includes(r.status) && (r.headers.get("location") || "").includes("/login"), `got ${r.status}`);
});
await check("admin redirects to login", async () => {
  const r = await req("/admin");
  expect([302, 307].includes(r.status), `got ${r.status}`);
});
for (const [path, method] of [["/api/shopify/sync", "POST"], ["/api/optimizer/optimize", "POST"], ["/api/exports/generate", "POST"], ["/api/listings/save", "POST"], ["/api/admin/stats", "GET"], ["/api/payments/create-session", "POST"]]) {
  await check(`${path} needs sign-in`, async () => {
    const r = await req(path, { method, headers: { "Content-Type": "application/json" }, body: method === "POST" ? "{}" : undefined });
    expect(r.status === 401, `got ${r.status}`);
  });
}
await check("Shopify webhook rejects unsigned", async () => {
  const r = await req("/api/webhooks/shopify/shop-redact", { method: "POST", headers: { "x-shopify-shop-domain": "x.myshopify.com" }, body: "{}" });
  expect(r.status === 401, `got ${r.status}`);
});
await check("Dodo webhook rejects unsigned", async () => {
  const r = await req("/api/webhooks/dodo", { method: "POST", headers: { "webhook-id": "x", "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": "v1,bad" }, body: "{}" });
  expect(r.status === 401 || r.status === 400, `got ${r.status}`);
});
await check("health endpoint", async () => {
  const r = await req("/api/health");
  const j = await r.json();
  expect(typeof j.ok === "boolean", "no ok field");
  if (!j.ok) console.log("     (health reports the database is unreachable — expected only without Supabase env)");
});
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
