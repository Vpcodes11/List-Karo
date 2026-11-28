import { LegalPage, LEGAL } from "@/components/legal/legal-page";

export const metadata = { title: "Refund & Cancellation Policy · ListKaro" };

export default function Refunds() {
  return (
    <LegalPage title="Refund & Cancellation Policy">
      <h2>Subscriptions</h2>
      <p>You can cancel any time from Settings → Manage billing. Cancellation stops the next renewal; you keep access until the end of the period you paid for. [ADD: your refund rule, e.g. &quot;We refund the first payment in full if you ask within 7 days.&quot;]</p>
      <h2>Done-For-You onboarding</h2>
      <p>[ADD: refund rule for the one-time service, e.g. full refund before work starts, none after the first upload.]</p>
      <h2>How to ask</h2>
      <p>Email {LEGAL.email} with the email you signed up with. Approved refunds go back to the original payment method via Dodo Payments within 5–10 business days.</p>
    </LegalPage>
  );
}
