import { Link } from "wouter";
import { useSEO } from "@/lib/seo";
import { LandingNav, LandingFooter } from "@/components/landing-nav";
import { trackEvent } from "@/lib/analytics";
import { TrendingUp, Clock, Shield, Star, Coins, CheckCircle2 } from "lucide-react";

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
    icon: TrendingUp,
    color: "#FF8A00",
    title: "Earn While You Chat",
    desc: "Get paid for every minute of video call time. Your earnings are credited automatically after each call — no manual tracking needed.",
  },
  {
    icon: Clock,
    color: "#FF3D6D",
    title: "Work on Your Schedule",
    desc: "Go online when it suits you. Morning, evening, or weekends — you control your hours completely. No minimum shifts.",
  },
  {
    icon: Star,
    color: "#D100FF",
    title: "Level Up & Earn More",
    desc: "As you complete more calls, your host level increases. Higher levels unlock higher per-minute rates — up to 75 coins/min.",
  },
  {
    icon: Coins,
    color: "#FF8A00",
    title: "Daily Bonus Coins",
    desc: "Build your daily login streak for bonus coins each day. Day 7 of your streak grants extra video call cards and bigger bonuses.",
  },
  {
    icon: Shield,
    color: "#FF3D6D",
    title: "Protected & Safe",
    desc: "Block any user with one tap. Post-call ratings protect you from bad actors. Our moderation team reviews all reports within 24 hours.",
  },
  {
    icon: TrendingUp,
    color: "#D100FF",
    title: "Transparent Payouts",
    desc: "Request a payout directly from your Earnings Dashboard. Bank transfer or UPI. All earnings tracked in real time.",
  },
];

const EARNING_LEVELS = [
  { level: "Level 1", rate: "45 coins/min", earn: "18 coins/min", inr: "₹7.20/min" },
  { level: "Level 2", rate: "55 coins/min", earn: "22 coins/min", inr: "₹8.80/min" },
  { level: "Level 3", rate: "65 coins/min", earn: "26 coins/min", inr: "₹10.40/min" },
  { level: "Level 5+", rate: "75 coins/min", earn: "30 coins/min", inr: "₹12.00/min" },
];

const STEPS = [
  {
    num: "01",
    title: "Create your host profile",
    desc: "Sign up with email or Google. Select Female during onboarding, add your photo, write your bio, and complete age verification.",
  },
  {
    num: "02",
    title: "Go online",
    desc: "Toggle your status to Online in the app. You'll immediately appear in the Discover feed where callers can browse and call you.",
  },
  {
    num: "03",
    title: "Take calls & earn",
    desc: "Accept incoming calls and earn 40% of every coin spent. Coins are credited to your balance after each call ends.",
  },
  {
    num: "04",
    title: "Withdraw your earnings",
    desc: "Request a payout from your Earnings Dashboard. Transfers are processed to your bank or UPI within 5–7 business days.",
  },
];

export default function HostsPage() {
  useSEO({
    title: "Earn Money from Video Calls — Become a Host | Flink Aroha",
    description:
      "Join Flink Aroha as a female host and earn real money through HD video calls. Earn 40% of every minute. Flexible schedule, transparent payouts, safe platform. Apply free.",
    keywords:
      "earn money video calling app, video call earning app, online earning chat app, earn money from video calls india, work from home for women",
    path: "/hosts",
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
            right: "5%",
            width: "40vw",
            height: "40vw",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(255,61,109,0.10) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(255,138,0,0.08)",
            border: "1px solid rgba(255,138,0,0.25)",
            borderRadius: 999,
            padding: "0.35rem 1.1rem",
            marginBottom: "2rem",
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#FF8A00", display: "inline-block", boxShadow: "0 0 8px #FF8A00" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "#FF8A00" }}>
            Hosts earning ₹40,000–₹1,20,000+/month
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
          Earn Real Money from
          <br />
          <GradientText>Video Calls</GradientText>
        </h1>

        <p
          style={{
            fontSize: "clamp(1rem, 2vw, 1.2rem)",
            color: "rgba(255,255,255,0.55)",
            maxWidth: 560,
            margin: "0 auto 2.5rem",
            lineHeight: 1.7,
          }}
        >
          Join thousands of women across India earning consistent income on their own schedule
          through Flink Aroha's HD video call platform. No experience needed.
        </p>

        <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/auth/login">
            <button
              onClick={() => trackEvent("cta_click", { source: "hosts_hero", cta: "apply_host" })}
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
              Apply as Host — It's Free →
            </button>
          </Link>
          <Link href="/blog/earn-money-video-calls">
            <button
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
              See Earning Guide
            </button>
          </Link>
        </div>

        {/* Earning quick stats */}
        <div
          style={{
            display: "flex",
            gap: "2rem",
            justifyContent: "center",
            flexWrap: "wrap",
            marginTop: "4rem",
            borderTop: "1px solid rgba(255,255,255,0.07)",
            paddingTop: "3rem",
          }}
        >
          {[
            { value: "40%", label: "of coins earned per call" },
            { value: "₹0.40", label: "per coin (payout rate)" },
            { value: "₹1.2L+", label: "top monthly earnings" },
            { value: "0", label: "subscription fees" },
          ].map(({ value, label }) => (
            <div key={label} style={{ textAlign: "center" }}>
              <div
                style={{
                  fontSize: "2rem",
                  fontWeight: 900,
                  background: GRAD_FULL,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                {value}
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Earnings table */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            How much can you <GradientText>earn?</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.4)", marginTop: "0.75rem", fontSize: 15 }}>
            Rates increase as you level up through completed calls.
          </p>
        </div>

        <div
          style={{
            background: "rgba(255,255,255,0.025)",
            border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 24,
            overflow: "hidden",
            maxWidth: 760,
            margin: "0 auto",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              padding: "1rem 1.75rem",
              background: "rgba(255,255,255,0.03)",
              borderBottom: "1px solid rgba(255,255,255,0.07)",
            }}
          >
            {["Host Level", "Caller Pays", "You Earn", "Per Minute"].map((h) => (
              <div
                key={h}
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "rgba(255,255,255,0.4)",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                {h}
              </div>
            ))}
          </div>
          {EARNING_LEVELS.map(({ level, rate, earn, inr }, i) => (
            <div
              key={level}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr 1fr",
                padding: "1.1rem 1.75rem",
                borderBottom:
                  i < EARNING_LEVELS.length - 1
                    ? "1px solid rgba(255,255,255,0.05)"
                    : "none",
                alignItems: "center",
              }}
            >
              <span style={{ fontWeight: 700, fontSize: 14 }}>{level}</span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>{rate}</span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 14 }}>{earn}</span>
              <span
                style={{
                  fontWeight: 800,
                  fontSize: 15,
                  background: GRAD_FULL,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                {inr}
              </span>
            </div>
          ))}
        </div>
        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.3)", fontSize: 13, marginTop: "1.25rem" }}>
          1 coin = ₹0.40 · Payouts via UPI / bank transfer · KYC required
        </p>
      </section>

      {/* Benefits */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            Why hosts <GradientText>choose us</GradientText>
          </h2>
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

      {/* Steps */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <h2 style={{ fontSize: "clamp(1.6rem, 3.5vw, 2.5rem)", fontWeight: 800 }}>
            How to <GradientText>get started</GradientText>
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
            Start earning <GradientText>today</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.5)", marginBottom: "1rem", fontSize: 15 }}>
            No subscription, no application fee, no minimum hours. Create your profile and go online in 5 minutes.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", alignItems: "center", marginBottom: "2rem" }}>
            {[
              "✅ Free to join — no subscription",
              "✅ 40% of all call revenue",
              "✅ Payout via bank or UPI",
            ].map((item) => (
              <span key={item} style={{ color: "rgba(255,255,255,0.55)", fontSize: 15 }}>
                {item}
              </span>
            ))}
          </div>
          <Link href="/auth/login">
            <button
              onClick={() => trackEvent("cta_click", { source: "hosts_bottom", cta: "apply_host" })}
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
              Become a Host — Free →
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
          zIndex: 40,
        }}
        className="sm:hidden"
      >
        <Link href="/auth/login">
          <button
            onClick={() => trackEvent("cta_click", { source: "hosts_sticky", cta: "apply_host" })}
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
            Apply as Host — Free →
          </button>
        </Link>
      </div>

      <LandingFooter />
    </div>
  );
}
