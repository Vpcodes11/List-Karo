import Link from "next/link";

/** Plain legal page. Text in [ADD: …] must be completed by the owner before launch. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:font-semibold [&_h2]:text-slate-900 [&_p]:mb-3 [&_li]:mb-1 [&_ul]:list-disc [&_ul]:pl-5">
      <Link href="/" className="text-xs text-slate-500 underline">← ListKaro</Link>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="text-xs text-slate-500">Last updated: [ADD: date]</p>
      {children}
    </main>
  );
}

export const LEGAL = {
  name: process.env.NEXT_PUBLIC_LEGAL_NAME || "[ADD: legal business name]",
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "[ADD: registered address]",
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "[ADD: support email]",
};
