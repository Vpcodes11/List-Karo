import { LegalPage, LEGAL } from "@/components/legal/legal-page";

export const metadata = { title: "Terms of Service · ListKaro" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>These terms are between you and {LEGAL.name}, {LEGAL.address} (&quot;ListKaro&quot;, &quot;we&quot;). By creating an account you agree to them.</p>
      <h2>What ListKaro does</h2>
      <p>ListKaro reads product data from your Shopify store (read-only) and helps you prepare listings and bulk-upload files for Indian marketplaces. We do not upload to marketplaces on your behalf unless you buy the Done-For-You service.</p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>You are the seller of record and are responsible for every listing you upload, including accuracy of product claims, HSN codes, GST rates and Legal Metrology declarations (manufacturer, packer, importer, country of origin).</li>
        <li>AI-written text and HSN/GST suggestions are drafts. Review them before upload. Marketplaces and tax authorities may reject or penalise incorrect information.</li>
        <li>You must have the right to sell the products and use the images you list.</li>
      </ul>
      <h2>Plans and billing</h2>
      <p>Paid plans renew monthly until cancelled. Payments are processed by Dodo Payments, our merchant of record. You can cancel any time from Settings; access continues until the end of the paid period. See the <a className="underline" href="/refunds">refund policy</a>.</p>
      <h2>Availability and liability</h2>
      <p>The service is provided &quot;as is&quot;. To the extent permitted by law, our total liability is limited to the fees you paid in the 3 months before the claim. We are not liable for marketplace rejections, delisting, penalties or lost sales.</p>
      <h2>Termination</h2>
      <p>You can delete your account at any time by writing to {LEGAL.email}. We may suspend accounts that misuse the service.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India; courts at [ADD: city] have jurisdiction.</p>
      <h2>Contact</h2>
      <p>{LEGAL.email}</p>
    </LegalPage>
  );
}
