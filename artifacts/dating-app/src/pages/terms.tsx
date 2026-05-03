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

export default function Terms() {
  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0f", color: "#fff", fontFamily: "'Outfit', sans-serif" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "2rem 1.5rem 5rem" }}>
        <Link href="/landing">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "rgba(255,255,255,0.5)", fontSize: 14, marginBottom: "2rem", cursor: "pointer" }}>
            <ArrowLeft size={16} /> Back
          </div>
        </Link>

        <div style={{ marginBottom: "2.5rem" }}>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "0.5rem" }}>Terms of Use</h1>
          <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 13 }}>Last updated: May 2025 · Effective immediately</p>
        </div>

        <p style={{ color: "rgba(255,255,255,0.6)", lineHeight: 1.8, marginBottom: "2.5rem", fontSize: "0.95rem" }}>
          These Terms of Use ("Terms") govern your access to and use of the Flink Aroha platform operated by Flink Aroha ("we", "us"). By creating an account or using our service you agree to these Terms. If you do not agree, do not use the platform.
        </p>

        <Section title="1. Terms of Use">
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}>You must be at least <strong>18 years old</strong> to use Flink Aroha. Providing a false date of birth to bypass this requirement is a material breach of these Terms.</li>
            <li style={{ marginBottom: "0.5rem" }}>You are responsible for maintaining the security of your account credentials and for all activity that occurs under your account.</li>
            <li style={{ marginBottom: "0.5rem" }}>You agree to use the platform only for lawful purposes and in a manner consistent with all applicable Indian and international laws.</li>
            <li style={{ marginBottom: "0.5rem" }}>Flink Aroha reserves the right to modify these Terms at any time. Continued use of the platform after changes constitutes acceptance.</li>
            <li>We may modify, suspend, or discontinue any part of the service at any time without prior notice.</li>
          </ul>
        </Section>

        <Section title="2. Prohibited Conduct">
          <p style={{ marginBottom: "0.75rem" }}>The following conduct is strictly prohibited and will result in immediate account suspension or permanent ban:</p>
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}><strong>Contact sharing</strong> — sharing or requesting any personal contact information including phone numbers, email addresses, social media handles, WhatsApp IDs, Instagram usernames, or any other off-platform identifiers.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Solicitation</strong> — soliciting money, gifts, or any form of compensation outside the platform's official coin and earnings system. This includes requesting direct bank transfers, gift cards, UPI payments, or any other off-platform transaction.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Escort or adult services</strong> — arranging or soliciting any form of in-person meeting, escort service, or adult/sexual service through the platform.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Harassment & abuse</strong> — sending abusive, threatening, sexually explicit unsolicited messages, or engaging in any form of harassment.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Fraud & impersonation</strong> — using fake photos, impersonating another person, or misrepresenting your identity in any way.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Spam & automation</strong> — using bots, scripts, or automated tools to interact with other users or the platform.</li>
            <li><strong>Minors</strong> — sharing, requesting, or distributing any sexual content involving minors. This will be immediately reported to law enforcement.</li>
          </ul>
        </Section>

        <Section title="3. Account Termination">
          <p style={{ marginBottom: "0.75rem" }}>
            We reserve the right to suspend or permanently terminate any account at our sole discretion, including but not limited to accounts that:
          </p>
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}>Violate any provision of these Terms.</li>
            <li style={{ marginBottom: "0.5rem" }}>Are reported multiple times by other users for misconduct.</li>
            <li style={{ marginBottom: "0.5rem" }}>Are found to be operated by a person under 18 years of age.</li>
            <li style={{ marginBottom: "0.5rem" }}>Engage in fraudulent payment behaviour including chargebacks without cause.</li>
            <li style={{ marginBottom: "0.5rem" }}>Are inactive for more than 12 consecutive months.</li>
          </ul>
          <p style={{ marginTop: "0.75rem" }}>
            Upon termination: your coin balance and any pending earnings under the minimum payout threshold are forfeited. Verified earnings that meet the payout threshold at the time of termination may be claimed within 30 days by contacting support, subject to review.
          </p>
          <p style={{ marginTop: "0.75rem" }}>
            You may appeal a termination by emailing <a href="mailto:support@flinkaroha.com" style={{ color: "#FF6B35" }}>support@flinkaroha.com</a> within 14 days. We will review appeals within 10 business days.
          </p>
        </Section>

        <Section title="4. Host Earnings Terms">
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}><strong>Earnings rate</strong> — female hosts earn 40% of the coin value of every call minute billed to the male caller. The coin-to-USD rate is $0.01 per coin.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>KYC requirement</strong> — hosts must complete and pass KYC verification (government ID + payout account) before they can request a withdrawal.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Minimum payout</strong> — the minimum withdrawal amount is 500 coins (~$5). Withdrawals below this threshold will not be processed.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Payout cooldown</strong> — only one withdrawal request may be in-flight at a time; a 7-day cooldown applies between approved payouts.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Payout methods</strong> — PayPal or international bank wire (SWIFT/BIC). Processing times: PayPal 1–3 business days; bank wire 3–7 business days. Currency conversion fees may apply for non-USD bank accounts.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Tax responsibility</strong> — hosts are solely responsible for declaring and paying any applicable income tax on earnings received. Flink Aroha does not withhold tax.</li>
            <li style={{ marginBottom: "0.5rem" }}><strong>Rate changes</strong> — the platform call rate and earnings share percentage may be updated with 14 days notice to hosts via in-app notification.</li>
            <li><strong>Misconduct</strong> — earnings from calls that result in a verified policy violation may be withheld pending investigation.</li>
          </ul>
        </Section>

        <Section title="5. Coins & Payments">
          <ul style={{ paddingLeft: "1.25rem", margin: 0 }}>
            <li style={{ marginBottom: "0.5rem" }}>Coins are a virtual currency redeemable only within the Flink Aroha platform. They have no cash value for male users.</li>
            <li style={{ marginBottom: "0.5rem" }}>Coins are non-transferable between accounts and expire if an account is terminated for policy violations.</li>
            <li style={{ marginBottom: "0.5rem" }}>All purchases are processed by PayPal. Flink Aroha does not store card details.</li>
            <li>Refund requests are governed by our <Link href="/privacy-policy"><span style={{ color: "#FF6B35", cursor: "pointer" }}>Coin Refund Policy</span></Link>.</li>
          </ul>
        </Section>

        <Section title="6. Disclaimers & Liability">
          <p style={{ marginBottom: "0.75rem" }}>
            Flink Aroha is provided "as is" without warranties of any kind. We do not guarantee uninterrupted service, and we are not liable for any damages arising from your use of the platform, including loss of coins due to technical issues beyond our control.
          </p>
          <p>
            We are not responsible for the conduct of any user. Users interact with each other at their own risk. Always exercise caution and report any misconduct using the in-app report feature.
          </p>
        </Section>

        <Section title="7. Governing Law">
          <p>
            These Terms are governed by the laws of India. Any disputes arising from these Terms shall be subject to the exclusive jurisdiction of the courts of India.
          </p>
        </Section>

        <Section title="8. Contact">
          <p>
            For questions about these Terms, contact:<br />
            <a href="mailto:support@flinkaroha.com" style={{ color: "#FF6B35" }}>support@flinkaroha.com</a>
          </p>
        </Section>

        <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "1.5rem", display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
          <Link href="/privacy-policy"><span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, cursor: "pointer" }}>Privacy Policy</span></Link>
          <Link href="/landing"><span style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, cursor: "pointer" }}>Home</span></Link>
        </div>
      </div>
    </div>
  );
}
