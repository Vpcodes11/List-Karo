import { LegalPage, LEGAL } from "@/components/legal/legal-page";

export const metadata = { title: "Privacy Policy · ListKaro" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>{LEGAL.name} (&quot;we&quot;) operates ListKaro. This policy explains what we collect and why, in line with India&apos;s Digital Personal Data Protection Act, 2023.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account: your email address and, if you add them, your seller details (manufacturer, packer, importer, country of origin).</li>
        <li>Shopify: your store domain, an encrypted access token, and your products, variants, prices, stock and images. We do not read or store your Shopify customers or orders.</li>
        <li>Billing: plan and payment status from Dodo Payments. We never see your card details.</li>
        <li>Technical: server logs needed to run and secure the service.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to provide the service: generating listings and export files, sending sign-in and export emails, and billing. Product text is sent to our AI provider (Anthropic or OpenAI) to write listings; it is not used to train their models under their API terms.</p>
      <h2>Processors</h2>
      <p>Supabase (database and sign-in), Vercel (hosting), Anthropic / OpenAI (AI), Resend (email), Dodo Payments (billing), Shopify (your store data).</p>
      <h2>Retention and deletion</h2>
      <p>Disconnecting your store deletes its synced products and listings. Uninstalling our Shopify app deletes your store data within 48 hours of Shopify&apos;s redact request. To delete your account, email {LEGAL.email}.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct or erase your data, or raise a grievance, by writing to our grievance officer: [ADD: name], {LEGAL.email}.</p>
    </LegalPage>
  );
}
