import { Link } from "wouter";
import { ArrowLeft, Tag, Zap, Bug, Shield, Star, Sparkles } from "lucide-react";

const BRAND_BG = "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)";
const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";

type ChangeType = "feature" | "fix" | "security" | "improvement" | "breaking";

interface Change {
  type: ChangeType;
  text: string;
}

interface Version {
  version: string;
  date: string;
  tag?: "latest" | "stable";
  summary: string;
  changes: Change[];
}

const VERSIONS: Version[] = [
  {
    version: "1.9.0",
    date: "May 4, 2026",
    tag: "latest",
    summary: "Full INR migration — Razorpay live, new coin packages, ₹0.40/coin host payout rate.",
    changes: [
      { type: "feature",     text: "Razorpay payment gateway fully integrated — real INR payments live with signature verification" },
      { type: "feature",     text: "New coin packages: ₹49 / 50c · ₹99 / 110c · ₹299 / 360c · ₹499 / 650c · ₹999 / 1,400c" },
      { type: "improvement", text: "Host payout rate updated to ₹0.40/coin (COIN_TO_INR = 0.40)" },
      { type: "improvement", text: "All $ and USD references replaced with ₹ and INR across the entire codebase" },
      { type: "improvement", text: "Withdrawal thresholds: first 500 coins = ₹200 · subsequent 200 coins = ₹80" },
      { type: "improvement", text: "TDS note added: hosts earning ₹50,000+/year subject to 10% TDS (Section 194J)" },
      { type: "improvement", text: "In-call top-up sheet shows ₹49, ₹99, ₹299 packages with correct coin totals" },
      { type: "improvement", text: "Razorpay order uses pre-calculated paise values from COIN_PACKAGES (not inr × 100)" },
      { type: "improvement", text: "Platform earnings admin panel uses INR estimates at ₹0.40/coin" },
      { type: "fix",         text: "Terms, hosts page, blog, landing, help pages all show ₹ payout rates" },
    ],
  },
  {
    version: "1.8.0",
    date: "May 3, 2026",
    summary: "Platform payment gateway removed — all PayPal code removed, Razorpay integration pending.",
    changes: [
      { type: "improvement", text: "All PayPal packages, routes, hooks, and components removed from the codebase" },
      { type: "improvement", text: "POST /api/coins/order and /api/coins/capture return 503 pending Razorpay integration" },
      { type: "improvement", text: "In-call top-up sheet replaced with TODO placeholder for Razorpay" },
      { type: "improvement", text: "Wallet buy buttons remain but show 'Payment coming soon' toast" },
      { type: "improvement", text: "KYC payout field renamed from paypalEmail to payoutEmail (DB column unchanged)" },
      { type: "fix",         text: "All public pages updated — no remaining PayPal branding or references" },
    ],
  },
  {
    version: "1.7.0",
    date: "May 3, 2026",
    summary: "International expansion — USD pricing, international KYC, and SWIFT host payouts.",
    changes: [
      { type: "feature",     text: "COIN_TO_USD = $0.01 — 5 packages from $0.99 (50 coins) to $12.99 (1,500 coins + 250 bonus)" },
      { type: "feature",     text: "International KYC: full name, country, payout email or bank account + SWIFT/BIC code" },
      { type: "feature",     text: "Host payouts via international wire transfer — replaces INR bank/UPI model" },
      { type: "improvement", text: "Earnings dashboard shows USD equivalent ($0.01/coin) instead of INR" },
      { type: "improvement", text: "Admin Withdrawals panel updated with amountUsd, payoutInfo, payoutEmail, countryCode columns" },
      { type: "improvement", text: "Wallet polls for balance update after checkout: 500 ms / 3 s / 8 s staggered retries" },
      { type: "fix",         text: "Removed all ₹ and Razorpay branding from all content and SEO pages" },
    ],
  },
  {
    version: "1.6.0",
    date: "May 2, 2026",
    summary: "Production hardening — instant coin crediting, Firestore-based admin auth, RTDB region fix, security patches.",
    changes: [
      { type: "fix",      text: "Coin purchases now credited instantly: /coins/verify credits directly after signature check — no webhook dependency" },
      { type: "fix",      text: "Firebase Realtime Database URL corrected to Asia Southeast 1 region — fixes presence/online status" },
      { type: "fix",      text: "Checkout page brand name typo fixed (Arora → Aroha)" },
      { type: "feature",  text: "Admin API now accepts any user with isAdmin:true in Firestore — no need to manually update ADMIN_UIDS env var" },
      { type: "feature",  text: "Referral share message now includes the app link (landing page URL) for WhatsApp/SMS shares" },
      { type: "feature",  text: "Live payment keys active in production — real payments enabled" },
      { type: "security", text: "14 dependency vulnerabilities patched: picomatch ReDoS, path-to-regexp DoS, lodash code injection, brace-expansion, yaml stack overflow, postcss XSS, uuid bounds check" },
      { type: "improvement", text: "ADMIN_UIDS default includes both legacy and current owner UIDs for seamless admin access" },
      { type: "improvement", text: "Webhook remains as idempotent backup — safe to fire even if verify already credited coins" },
    ],
  },
  {
    version: "1.5.0",
    date: "May 2, 2026",
    summary: "Full UI rebrand to Flink Aroha — premium dark purple theme, new logo, Outfit font.",
    changes: [
      { type: "feature", text: "Brand renamed from 'Flink Arora' to 'Flink Aroha' across all surfaces" },
      { type: "feature", text: "New deep purple / near-black background theme (#0A0015 → #1F0038)" },
      { type: "feature", text: "Brand gradient: orange #FF8A00 → pink #FF3D6D → magenta #D100FF" },
      { type: "feature", text: "Real logo assets (icon + wordmark) integrated in all headers, splash, and nav" },
      { type: "feature", text: "Outfit font replaces Playfair Display throughout — cleaner and modern" },
      { type: "feature", text: "Login page redesigned: split-screen desktop layout with ambient glow orbs" },
      { type: "feature", text: "Bottom nav and sidebar updated with brand orange active indicator + glow dots" },
      { type: "feature", text: "Public landing page at /landing with features, how-it-works, and coin economy" },
      { type: "feature", text: "In-app changelog page at /changelog (this page)" },
      { type: "improvement", text: "Glass morphism nav bar: backdrop-blur + semi-transparent dark bg" },
      { type: "improvement", text: "Splash screen uses actual logo images with animated glow ring" },
      { type: "improvement", text: "CSS utilities: .btn-brand, .gradient-text, .glass-card, .card-hover, .online-dot" },
      { type: "fix", text: "Removed all Playfair Display inline style overrides from 8+ pages" },
      { type: "fix", text: "Razorpay checkout merchant name corrected to 'Flink Aroha'" },
    ],
  },
  {
    version: "1.4.0",
    date: "April 28, 2026",
    tag: "stable",
    summary: "Admin Dashboard with 5-tab management console and reporting system.",
    changes: [
      { type: "feature", text: "Admin dashboard at /admin — protected by ADMIN_UIDS environment variable" },
      { type: "feature", text: "Users tab: search, suspend, and unsuspend any account" },
      { type: "feature", text: "Reports tab: review Firestore reports, mark as reviewed / take action" },
      { type: "feature", text: "Withdrawals tab: approve or reject payout requests with reason" },
      { type: "feature", text: "Flagged Accounts tab: review and clear auto-flagged low-rated users" },
      { type: "feature", text: "Revenue tab: platform earnings chart with daily breakdown" },
      { type: "improvement", text: "Auto-suspend men flagged 'uncomfortable' by 3+ female hosts (7-day ban)" },
      { type: "improvement", text: "Auto-flag women with avg rating < 3.5 after 10+ calls → low_rating=true" },
    ],
  },
  {
    version: "1.3.0",
    date: "April 20, 2026",
    summary: "Hardened payment flow with Razorpay webhooks, chargeback protection, and first-purchase bonus.",
    changes: [
      { type: "security", text: "Webhook signature verification via HMAC SHA-256 (timing-safe compare)" },
      { type: "security", text: "Idempotency guard: Firestore processed_payments/{paymentId} deduplication" },
      { type: "security", text: "Wallet auto-frozen after 2 chargebacks — purchase buttons disabled in UI" },
      { type: "feature", text: "30% first-purchase bonus coins automatically credited on first payment" },
      { type: "feature", text: "5% streak discount on coin purchases — consumed on successful payment" },
      { type: "feature", text: "Capacitor Browser tab checkout for Play Store WebView compliance" },
      { type: "feature", text: "Frontend polls balance after checkout with staggered retries (3s/8s/18s/30s)" },
      { type: "improvement", text: "payment.failed and refund.created events logged to payment_issues collection" },
    ],
  },
  {
    version: "1.2.0",
    date: "April 10, 2026",
    summary: "Daily streak system, gender-split rewards, calling cards, and random call feature.",
    changes: [
      { type: "feature", text: "7-day login streak with gender-split rewards (men: discounts, women: coins)" },
      { type: "feature", text: "Random call cards (1 free/day) — 30-second matches with online women" },
      { type: "feature", text: "Video call cards — bonus tickets earned on Day 7 streak" },
      { type: "feature", text: "5-minute cooldown after each random call (server-enforced)" },
      { type: "feature", text: "Declined-call streak penalty — cooldown escalation on repeated declines" },
      { type: "feature", text: "Referral program: 50 coins to inviter, 20 bonus coins to invitee" },
      { type: "improvement", text: "Discover page shows daily reward banner when unclaimed" },
      { type: "fix", text: "Random call cooldown timer now syncs to server-authoritative state on poll" },
    ],
  },
  {
    version: "1.1.0",
    date: "March 28, 2026",
    summary: "Post-call ratings, online presence (RTDB), messaging, and call history.",
    changes: [
      { type: "feature", text: "Post-call ratings screen — men give stars + comment, women give stars + flag chips" },
      { type: "feature", text: "Online presence via Firebase RTDB with onDisconnect cleanup guarantee" },
      { type: "feature", text: "PATCH /api/users/:uid/presence mirrors status to Postgres + Firestore" },
      { type: "feature", text: "Real-time messaging via Supabase Realtime subscriptions" },
      { type: "feature", text: "Call history page for both genders" },
      { type: "feature", text: "Block & report system with Firestore storage" },
      { type: "feature", text: "Blocked users management page at /blocked-users" },
      { type: "improvement", text: "Zombie guard resets sessions stuck online >4 hours (runs every 30 min)" },
      { type: "improvement", text: "Online indicator shows green dot + 'Active Xm/h/d ago' from lastSeen" },
    ],
  },
  {
    version: "1.0.0",
    date: "March 10, 2026",
    summary: "Initial launch — Firebase auth, video calls, coin wallet, Razorpay, discover, profiles.",
    changes: [
      { type: "feature", text: "Firebase Auth: Google Sign-In and Email/Password" },
      { type: "feature", text: "Agora RTC HD video calling with level-based billing (45 + 10×level coins/min)" },
      { type: "feature", text: "Coin wallet: purchase via Razorpay, view balance and transactions" },
      { type: "feature", text: "Discover page: browse online women by proximity" },
      { type: "feature", text: "Profile setup: name, gender, age, DOB, bio, photo, location, interests" },
      { type: "feature", text: "Age verification gate (18+ mandatory via Firestore DOB storage)" },
      { type: "feature", text: "Women's Earnings dashboard with 40% revenue share and payout requests" },
      { type: "feature", text: "Supabase call signaling (incoming_call + call_declined broadcast events)" },
      { type: "feature", text: "Incoming call ringing modal for female hosts" },
      { type: "feature", text: "Object Storage (Replit) for profile photo uploads" },
    ],
  },
];

const typeConfig: Record<ChangeType, { icon: React.ElementType; color: string; label: string }> = {
  feature: { icon: Sparkles, color: "#FF8A00", label: "New" },
  improvement: { icon: Zap, color: "#FF3D6D", label: "Improved" },
  fix: { icon: Bug, color: "#60C060", label: "Fixed" },
  security: { icon: Shield, color: "#D100FF", label: "Security" },
  breaking: { icon: Tag, color: "#FF4444", label: "Breaking" },
};

export default function Changelog() {
  return (
    <div style={{ background: BRAND_BG, minHeight: "100vh", fontFamily: "'Outfit', sans-serif", color: "#fff" }}>

      {/* Nav */}
      <nav style={{ position: "sticky", top: 0, zIndex: 50, background: "rgba(10,0,21,0.85)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 1.5rem", height: 60, display: "flex", alignItems: "center", gap: "1rem" }}>
          <Link href="/landing">
            <button style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)", borderRadius: 999, padding: "0.4rem 0.875rem", color: "rgba(255,255,255,0.6)", fontSize: 13, cursor: "pointer" }}>
              <ArrowLeft size={14} /> Back
            </button>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/logo-icon.png" alt="Flink Aroha" style={{ width: 28, height: 28, borderRadius: 8, objectFit: "cover" }} />
            <span style={{ fontWeight: 700, fontSize: 16 }}>Changelog</span>
          </div>
        </div>
      </nav>

      {/* Header */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "3.5rem 1.5rem 2rem" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,138,0,0.08)", border: "1px solid rgba(255,138,0,0.2)", borderRadius: 999, padding: "0.3rem 0.875rem", marginBottom: "1.25rem" }}>
          <Star size={13} color="#FF8A00" />
          <span style={{ fontSize: 12, fontWeight: 600, color: "#FF8A00" }}>Version History</span>
        </div>
        <h1 style={{ fontSize: "2.25rem", fontWeight: 900, marginBottom: "0.75rem" }}>
          What's New in{" "}
          <span style={{ background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
            Flink Aroha
          </span>
        </h1>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, lineHeight: 1.7 }}>
          A complete log of every release — features added, bugs fixed, and improvements shipped.
        </p>
      </div>

      {/* Version list */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        <div style={{ position: "relative" }}>
          {/* Timeline line */}
          <div style={{ position: "absolute", left: 16, top: 8, bottom: 8, width: 1, background: "rgba(255,255,255,0.07)", zIndex: 0 }} />

          <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
            {VERSIONS.map((v) => (
              <div key={v.version} style={{ position: "relative", paddingLeft: "3rem" }}>
                {/* Timeline dot */}
                <div style={{ position: "absolute", left: 8, top: 6, width: 18, height: 18, borderRadius: "50%", background: v.tag === "latest" ? GRAD : "rgba(255,255,255,0.12)", border: "3px solid #0A0015", zIndex: 1 }} />

                {/* Version card */}
                <div style={{ background: "rgba(255,255,255,0.03)", border: v.tag === "latest" ? "1px solid rgba(255,138,0,0.2)" : "1px solid rgba(255,255,255,0.07)", borderRadius: 20, padding: "1.75rem", overflow: "hidden" }}>
                  {/* Header */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: "0.75rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontWeight: 900, fontSize: 20 }}>v{v.version}</span>
                      {v.tag && (
                        <span style={{
                          fontSize: 11, fontWeight: 700, padding: "0.2rem 0.6rem", borderRadius: 999,
                          background: v.tag === "latest" ? GRAD : "rgba(255,255,255,0.08)",
                          color: v.tag === "latest" ? "#fff" : "rgba(255,255,255,0.6)",
                        }}>
                          {v.tag.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 13, color: "rgba(255,255,255,0.35)" }}>{v.date}</span>
                  </div>
                  <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, marginBottom: "1.25rem", lineHeight: 1.6 }}>{v.summary}</p>

                  {/* Change list */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
                    {v.changes.map((change, i) => {
                      const cfg = typeConfig[change.type];
                      const Icon = cfg.icon;
                      return (
                        <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0, marginTop: 1 }}>
                            <Icon size={13} color={cfg.color} />
                            <span style={{ fontSize: 10, fontWeight: 700, color: cfg.color, minWidth: 54, textTransform: "uppercase", letterSpacing: "0.04em" }}>{cfg.label}</span>
                          </div>
                          <span style={{ color: "rgba(255,255,255,0.65)", fontSize: 13.5, lineHeight: 1.55 }}>{change.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
