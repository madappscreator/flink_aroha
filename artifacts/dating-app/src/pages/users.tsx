import { Link } from "wouter";
import { useSEO } from "@/lib/seo";
import { LandingNav, LandingFooter } from "@/components/landing-nav";
import { trackEvent } from "@/lib/analytics";
import { Video, Gift, Shield, Zap, Star, CheckCircle2 } from "lucide-react";

const BRAND_BG = "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)";
const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";
const GRAD_FULL = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

function GradientText({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        background: GRAD_FULL,
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent",
        backgroundClip: "text",
      }}
    >
      {children}
    </span>
  );
}

const BENEFITS = [
  {
    icon: Video,
    color: "#FF8A00",
    title: "HD Live Video Calls",
    desc: "Connect face-to-face through Agora-powered HD video. Crystal-clear quality even on mobile data — no downloads required.",
  },
  {
    icon: Zap,
    color: "#FF3D6D",
    title: "Free Daily Random Call",
    desc: "Get one free random 30-second call card every day. No purchase required — just tap and connect with a real woman online right now.",
  },
  {
    icon: Star,
    color: "#D100FF",
    title: "Daily Streak Discounts",
    desc: "Log in every day to build your streak and unlock a 5% discount on your next coin purchase. Day 7 also grants bonus video call cards.",
  },
  {
    icon: Gift,
    color: "#FF8A00",
    title: "30% Bonus on First Purchase",
    desc: "Your first coin top-up comes with a 30% coin bonus automatically applied. More coins, more conversations.",
  },
  {
    icon: Shield,
    color: "#FF3D6D",
    title: "Safe & Verified Platform",
    desc: "All profiles are age-verified (18+). Post-call ratings, block tools, and an active moderation team keep the platform safe.",
  },
  {
    icon: Star,
    color: "#D100FF",
    title: "Referral Rewards",
    desc: "Invite friends with your unique code. You earn 50 coins per successful referral; new users get 20 bonus coins when they join.",
  },
];

const COIN_PACKAGES = [
  { coins: 100, bonus: 30, price: 99, label: "Starter", popular: false },
  { coins: 300, bonus: 100, price: 249, label: "Popular", popular: true },
  { coins: 700, bonus: 280, price: 499, label: "Best Value", popular: false },
];

const STEPS = [
  {
    num: "01",
    title: "Create your account",
    desc: "Sign up with Google or email in under 60 seconds. Complete age verification — it takes one step.",
  },
  {
    num: "02",
    title: "Top up with coins",
    desc: "Purchase coins instantly via PayPal (USD). Your first top-up includes a 30% bonus. Or start with your free daily random call card.",
  },
  {
    num: "03",
    title: "Start calling",
    desc: "Browse women's profiles on Discover, tap Call, and connect live. Coins deduct per minute only while connected.",
  },
];

const TRUST_ITEMS = [
  { emoji: "🔒", label: "PayPal Secure Payments" },
  { emoji: "✅", label: "Age-Verified Profiles" },
  { emoji: "⚡", label: "Agora HD Video" },
  { emoji: "⭐", label: "Post-Call Ratings" },
  { emoji: "🛡️", label: "24h Moderation" },
  { emoji: "📱", label: "Works on Any Device" },
];

export default function UsersPage() {
  useSEO({
    title: "Start Free Video Calls — Real-Time Video Chat App | Flink Aroha",
    description:
      "Connect instantly through HD live video calls on Flink Aroha. Get free coins, try a random video call for free, and meet real people online. India's best video calling app.",
    keywords:
      "video calling app, live video chat, random video call app, talk to strangers video call, instant video chat online, free video call india",
    path: "/users",
  });

  return (
    <div
      style={{
        background: BRAND_BG,
        minHeight: "100vh",
        fontFamily: "'Outfit', sans-serif",
        color: "#fff",
      }}
    >
      <LandingNav />

      {/* Hero */}
      <section
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "5rem 1.5rem 4rem",
          textAlign: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "-5%",
            left: "5%",
            width: "45vw",
            height: "45vw",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(255,138,0,0.10) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />

        {/* Urgency badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(255,61,109,0.10)",
            border: "1px solid rgba(255,61,109,0.25)",
            borderRadius: 999,
            padding: "0.35rem 1.1rem",
            marginBottom: "2rem",
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#FF3D6D", display: "inline-block", boxShadow: "0 0 8px #FF3D6D", animation: "pulse 1.5s infinite" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "#FF3D6D" }}>
            Limited free calls daily — grab yours now
          </span>
        </div>

        <h1
          style={{
            fontSize: "clamp(2.5rem, 6vw, 4.5rem)",
            fontWeight: 900,
            lineHeight: 1.1,
            marginBottom: "1.5rem",
          }}
        >
          Real-Time Video Calling
          <br />
          <GradientText>Start for Free</GradientText>
        </h1>

        <p
          style={{
            fontSize: "clamp(1rem, 2vw, 1.2rem)",
            color: "rgba(255,255,255,0.55)",
            maxWidth: 540,
            margin: "0 auto 2.5rem",
            lineHeight: 1.7,
          }}
        >
          Browse real profiles, start an HD live video call, and connect with women online right
          now. One free random call every single day — no purchase needed.
        </p>

        <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/guest-call">
            <button
              onClick={() => trackEvent("cta_click", { source: "users_hero", cta: "start_free" })}
              style={{
                background: GRAD,
                border: 0,
                color: "#fff",
                fontWeight: 800,
                padding: "1rem 2.25rem",
                borderRadius: 999,
                fontSize: 16,
                cursor: "pointer",
                boxShadow: "0 8px 32px rgba(255,61,109,0.4)",
              }}
            >
              Get Free Coins &amp; Start →
            </button>
          </Link>
          <Link href="/auth/login">
            <button
              onClick={() => trackEvent("cta_click", { source: "users_hero", cta: "random_call" })}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.14)",
                color: "#fff",
                fontWeight: 600,
                padding: "1rem 2.25rem",
                borderRadius: 999,
                fontSize: 16,
                cursor: "pointer",
              }}
            >
              Try a Free Call
            </button>
          </Link>
        </div>
      </section>

      {/* Benefits */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            Everything you need to <GradientText>connect</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.4)", marginTop: "0.75rem", fontSize: 15 }}>
            Built for real connections — no filters, no bots.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
            gap: "1.25rem",
          }}
        >
          {BENEFITS.map(({ icon: Icon, color, title, desc }) => (
            <div
              key={title}
              style={{
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 20,
                padding: "1.75rem",
                transition: "border-color 0.2s, transform 0.2s",
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.borderColor = `${color}35`;
                e.currentTarget.style.transform = "translateY(-2px)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: `${color}18`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "1rem",
                }}
              >
                <Icon size={22} color={color} />
              </div>
              <h3 style={{ fontWeight: 700, fontSize: 16, marginBottom: "0.5rem" }}>{title}</h3>
              <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 14, lineHeight: 1.65 }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Coin packages */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            Simple, <GradientText>transparent pricing</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.4)", marginTop: "0.75rem", fontSize: 15 }}>
            No subscriptions. Buy coins when you need them. Calls cost 45–75 coins/min depending on the host's level.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1.25rem",
            maxWidth: 760,
            margin: "0 auto",
          }}
        >
          {COIN_PACKAGES.map(({ coins, bonus, price, label, popular }) => (
            <div
              key={label}
              style={{
                background: popular
                  ? "linear-gradient(135deg, rgba(255,138,0,0.08), rgba(255,61,109,0.08))"
                  : "rgba(255,255,255,0.025)",
                border: popular
                  ? "1px solid rgba(255,138,0,0.35)"
                  : "1px solid rgba(255,255,255,0.07)",
                borderRadius: 20,
                padding: "2rem 1.75rem",
                textAlign: "center",
                position: "relative",
              }}
            >
              {popular && (
                <div
                  style={{
                    position: "absolute",
                    top: -12,
                    left: "50%",
                    transform: "translateX(-50%)",
                    background: GRAD,
                    color: "#fff",
                    fontSize: 11,
                    fontWeight: 800,
                    padding: "0.25rem 1rem",
                    borderRadius: 999,
                    whiteSpace: "nowrap",
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                  }}
                >
                  Most Popular
                </div>
              )}
              <div
                style={{
                  fontSize: "2.5rem",
                  fontWeight: 900,
                  background: GRAD_FULL,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                  marginBottom: "0.25rem",
                }}
              >
                {coins + bonus}
              </div>
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: "0.75rem" }}>
                {coins} coins{bonus > 0 ? ` + ${bonus} bonus` : ""}
              </div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "1.25rem" }}>
                ${price}
              </div>
              <Link href="/auth/login">
                <button
                  onClick={() => trackEvent("cta_click", { source: "users_pricing", package: label })}
                  style={{
                    background: popular ? GRAD : "rgba(255,255,255,0.08)",
                    border: popular ? 0 : "1px solid rgba(255,255,255,0.12)",
                    color: "#fff",
                    fontWeight: 700,
                    padding: "0.6rem 1.5rem",
                    borderRadius: 999,
                    cursor: "pointer",
                    width: "100%",
                    fontSize: 14,
                  }}
                >
                  Get {label}
                </button>
              </Link>
            </div>
          ))}
        </div>
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13, marginTop: "1.5rem" }}>
          Secure payments via PayPal · Coins never expire · First purchase includes 30% bonus
        </p>
      </section>

      {/* How it works */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            How it <GradientText>works</GradientText>
          </h2>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1.5rem",
          }}
        >
          {STEPS.map(({ num, title, desc }) => (
            <div
              key={num}
              style={{
                background: "rgba(255,255,255,0.025)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: 20,
                padding: "2rem",
              }}
            >
              <div
                style={{
                  fontSize: "2.5rem",
                  fontWeight: 900,
                  background: GRAD_FULL,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                  marginBottom: "1rem",
                  lineHeight: 1,
                }}
              >
                {num}
              </div>
              <h3 style={{ fontWeight: 700, fontSize: 17, marginBottom: "0.5rem" }}>{title}</h3>
              <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 14, lineHeight: 1.65 }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <div
          style={{
            background: "rgba(255,255,255,0.025)",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: 24,
            padding: "2rem 2.5rem",
            display: "flex",
            flexWrap: "wrap",
            gap: "1.25rem",
            justifyContent: "center",
          }}
        >
          {TRUST_ITEMS.map(({ emoji, label }) => (
            <div
              key={label}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <span style={{ fontSize: 18 }}>{emoji}</span>
              <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 500 }}>{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem 6rem" }}>
        <div
          style={{
            background: "linear-gradient(135deg, rgba(255,138,0,0.08), rgba(255,61,109,0.08), rgba(209,0,255,0.06))",
            border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 28,
            padding: "4rem 2rem",
            textAlign: "center",
          }}
        >
          <h2 style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", fontWeight: 800, marginBottom: "1rem" }}>
            Your first free call is <GradientText>waiting</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.5)", marginBottom: "2rem", fontSize: 15 }}>
            Create an account in 60 seconds. Your free daily random call card is ready to use.
          </p>
          <Link href="/auth/login">
            <button
              onClick={() => trackEvent("cta_click", { source: "users_bottom", cta: "get_started" })}
              style={{
                background: GRAD,
                border: 0,
                color: "#fff",
                fontWeight: 800,
                padding: "1rem 2.5rem",
                borderRadius: 999,
                fontSize: 18,
                cursor: "pointer",
                boxShadow: "0 8px 32px rgba(255,61,109,0.4)",
              }}
            >
              Get Free Coins &amp; Start Calling →
            </button>
          </Link>
        </div>
      </section>

      {/* Sticky mobile CTA */}
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          padding: "1rem 1.5rem",
          background: "rgba(10,0,21,0.95)",
          backdropFilter: "blur(20px)",
          borderTop: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          gap: "0.75rem",
          zIndex: 40,
        }}
        className="sm:hidden"
      >
        <Link href="/auth/login" style={{ flex: 1 }}>
          <button
            onClick={() => trackEvent("cta_click", { source: "users_sticky", cta: "start_free" })}
            style={{
              background: GRAD,
              border: 0,
              color: "#fff",
              fontWeight: 800,
              padding: "0.9rem",
              borderRadius: 999,
              fontSize: 15,
              cursor: "pointer",
              width: "100%",
              boxShadow: "0 4px 20px rgba(255,61,109,0.4)",
            }}
          >
            Start Free Call →
          </button>
        </Link>
      </div>

      <LandingFooter />
    </div>
  );
}
