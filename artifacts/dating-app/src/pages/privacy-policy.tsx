import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

const GRAD = "linear-gradient(135deg, #FF6B35 0%, #FF1B6B 50%, #A855F7 100%)";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section style={{ marginBottom: "2.5rem" }}>
    <h2 style={{
      fontSize: "1.15rem", fontWeight: 700, marginBottom: "0.75rem",
      background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
    }}>
      {title}
    </h2>
    <div style={{ color: "rgba(255,255,255,0.75)", lineHeight: 1.8, fontSize: "0.95rem" }}>
      {children}
    </div>
  </section>
);

export default function PrivacyPolicy() {
  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0f", color: "#fff", fontFamily: "'Outfit', sans-serif" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "2rem 1.5rem 5rem" }}>
        <Link href="/landing">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "rgba(255,255,255,0.5)", fontSize: 14, marginBottom: "2rem", cursor: "pointer" }}>
            <ArrowLeft size={16} /> Back
          </div>
        </Link>

        <div style={{ marginBottom: "2.5rem" }}>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "0.5rem" }}>Privacy Policy</h1>
          <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 13 }}>Last updated: May 2025 · Effective immediately</p>
        </div>

        <p style={{ color: "rgba(255,255,255,0.6)", lineHeight: 1.8, marginBottom: "2.5rem", fontSize: "0.95rem" }}>
          Flink Aroha ("we", "us", "our") is committed to protecting your privacy. This policy explains what data we collect, how we use it, and your rights. By using Flink Aroha you agree to this policy.
        </p>

        <Section title="1. Data We Collect">
          <p style={{ marginBottom: "0.75rem" }}>We collect the following categories of information:</p>
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}><strong>Account data</strong> — name, email address, date of birth, gender, profile photo, and bio, provided during sign-up or onboarding.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Usage data</strong> — pages visited, call durations, call history, and in-app actions used to improve the service.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Device & network data</strong> — IP address, browser type, device model, and operating system for security and rate-limiting purposes.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Payment data</strong> — coin purchase amounts and transaction IDs. Full card or bank details are handled exclusively by our payment processor and are never stored on our servers.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Communications</strong> — in-app messages and call metadata (participants, duration). Message content is not read by us unless required for a safety investigation.</li>
            <li><strong>KYC data (hosts only)</strong> — full name, government ID, and payout account details required for earnings withdrawal.</li>
          </ul>
        </Section>

        <Section title="2. How We Use Your Data">
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}>To operate and improve the Flink Aroha platform, including matchmaking, video calling, and messaging.</li>
            <li style={{ marginBottom: "0.5rem" }}>To process coin purchases and credit host earnings.</li>
            <li style={{ marginBottom: "0.5rem" }}>To enforce community guidelines, detect fraud, and maintain platform security.</li>
            <li style={{ marginBottom: "0.5rem" }}>To send service notifications (call alerts, payment confirmations, policy updates).</li>
            <li style={{ marginBottom: "0.5rem" }}>To comply with applicable laws and respond to lawful requests from authorities.</li>
            <li>We do <strong>not</strong> sell your personal data to third parties for advertising.</li>
          </ul>
        </Section>

        <Section title="3. Age Restriction — 18+ Only">
          <p style={{ marginBottom: "0.75rem" }}>
            Flink Aroha is strictly for users aged <strong>18 years and older</strong>. We collect date of birth during onboarding and deny access to anyone under 18. If we become aware that a user is under 18, their account will be permanently terminated and their data deleted within 30 days.
          </p>
          <p>
            By creating an account you confirm that you are at least 18 years old. Parents or guardians who believe their minor child has registered should contact us immediately at <a href="mailto:support@flinkaroha.com" style={{ color: "#FF6B35" }}>support@flinkaroha.com</a>.
          </p>
        </Section>

        <Section title="4. No Contact Sharing Policy">
          <p style={{ marginBottom: "0.75rem" }}>
            To protect the privacy and safety of all users, sharing personal contact information (phone numbers, social media handles, email addresses, messaging app IDs, or any other off-platform contact details) is <strong>strictly prohibited</strong> on Flink Aroha.
          </p>
          <p>
            Accounts found sharing or soliciting contact information will be immediately suspended or permanently banned. All conversations may be reviewed for policy violations when a report is submitted.
          </p>
        </Section>

        <Section title="5. Coin Refund Policy">
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}><strong>Unused coins</strong> — coins that have never been spent may be eligible for a refund within 7 days of purchase. Contact us with your transaction ID.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Spent coins</strong> — coins used in calls or sent as gifts are non-refundable.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Technical errors</strong> — if coins were deducted due to a proven technical fault on our side, we will restore the coins or issue a refund at our discretion.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Chargebacks</strong> — initiating a chargeback without contacting us first will result in immediate account suspension. We cooperate fully with payment processor dispute processes.</li>
            <li>All refund requests must be submitted to <a href="mailto:support@flinkaroha.com" style={{ color: "#FF6B35" }}>support@flinkaroha.com</a> within 30 days of the transaction.</li>
          </ul>
        </Section>

        <Section title="6. Data Retention & Deletion">
          <p style={{ marginBottom: "0.75rem" }}>
            We retain your data for as long as your account is active. You may request deletion of your account and associated data at any time by emailing us. We will process deletion requests within 30 days, except where data must be retained for legal or fraud-prevention purposes.
          </p>
        </Section>

        <Section title="7. Third-Party Services">
          <p>
            We use the following third-party services which have their own privacy policies: Firebase (authentication, presence), Supabase (messaging), Agora (video calls), Razorpay (payments), and Replit (infrastructure). We are not responsible for the privacy practices of these providers.
          </p>
        </Section>

        <Section title="8. Contact Us">
          <p>
            For privacy questions, data deletion requests, or GDPR/DPDP Act inquiries, contact:<br />
            <a href="mailto:support@flinkaroha.com" style={{ color: "#FF6B35" }}>support@flinkaroha.com</a><br />
            We aim to respond within 5 business days.
          </p>
        </Section>

        <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "1.5rem", display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
          <Link href="/terms"><span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, cursor: "pointer" }}>Terms of Use</span></Link>
          <Link href="/landing"><span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, cursor: "pointer" }}>Home</span></Link>
        </div>
      </div>
    </div>
  );
}
