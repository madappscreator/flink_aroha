import { Link } from "wouter";
import { Video, Coins, Gift, Shield, Zap, Users, Star, MessageSquare, TrendingUp, CheckCircle2 } from "lucide-react";
import { useSEO } from "@/lib/seo";
import { trackEvent } from "@/lib/analytics";

const BRAND_BG = "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)";
const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";
const GRAD_FULL = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

function GradientText({ children }: { children: React.ReactNode }) {
  return (
    <span style={{ background: GRAD_FULL, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
      {children}
    </span>
  );
}

const features = [
  {
    icon: Video,
    title: "Live HD Video Calls",
    desc: "Crystal-clear Agora-powered video calls. Connect face-to-face with real people in seconds.",
    color: "#FF8A00",
  },
  {
    icon: Coins,
    title: "Coin Economy",
    desc: "Men purchase coins to make calls. Women earn coins from calls and gifts — redeemable as cash.",
    color: "#FF3D6D",
  },
  {
    icon: Gift,
    title: "Virtual Gifts",
    desc: "Send animated gifts during calls and chats. Hosts earn 40% of every gift's coin value.",
    color: "#D100FF",
  },
  {
    icon: Zap,
    title: "Random Calls",
    desc: "One free random 30-second call per day with a random online woman using a calling card.",
    color: "#FF8A00",
  },
  {
    icon: Star,
    title: "Daily Streak Rewards",
    desc: "Log in daily to build a 7-day streak. Men earn purchase discounts; women earn bonus coins.",
    color: "#FF3D6D",
  },
  {
    icon: MessageSquare,
    title: "Real-Time Messaging",
    desc: "Instant chat powered by Supabase Realtime. Message anyone you've connected with.",
    color: "#D100FF",
  },
  {
    icon: Shield,
    title: "Safe & Verified",
    desc: "Age verification, block/report system, post-call ratings, and automated moderation.",
    color: "#FF8A00",
  },
  {
    icon: TrendingUp,
    title: "Earnings Dashboard",
    desc: "Female hosts track earnings, call history, and request cash payouts from a dedicated dashboard.",
    color: "#FF3D6D",
  },
  {
    icon: Users,
    title: "Referral Program",
    desc: "Invite friends with a unique code. Earn 50 coins per successful referral; new users get 20 bonus coins.",
    color: "#D100FF",
  },
];

const howItWorksMen = [
  "Create your account and complete age verification",
  "Browse women's profiles on the Discover page",
  "Buy coins securely (₹ INR) to start calling",
  "Start a live video call — coins deduct per minute",
  "Rate your experience and build your history",
];

const howItWorksFemale = [
  "Sign up and set up your host profile",
  "Go online — men can discover and call you",
  "Earn coins for every minute of video time",
  "Collect gifts and bonuses from daily streaks",
  "Request cash payouts once you hit the threshold",
];

const stats = [
  { value: "HD", label: "Video Quality" },
  { value: "24/7", label: "Availability" },
  { value: "₹0.40", label: "Per Coin (host rate)" },
  { value: "7-Day", label: "Streak Rewards" },
];

export default function Landing() {
  useSEO({
    title: "Flink Aroha — Real-Time Video Calling & Live Interaction App",
    description:
      "Join Flink Aroha for live HD video and audio calls. Connect instantly with real people, earn money as a host, or try a free random video chat. India's best video calling app.",
    keywords:
      "video calling app, live video chat, real-time calling app, random video call app, earn money video calling app, video call earning app, talk to strangers video call",
    path: "/landing",
  });

  return (
    <div style={{ background: BRAND_BG, minHeight: "100vh", fontFamily: "'Outfit', sans-serif", color: "#fff" }}>

      {/* Nav */}
      <nav style={{ position: "sticky", top: 0, zIndex: 50, background: "rgba(10,0,21,0.92)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 1.5rem", height: 64, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontWeight: 800, fontSize: 18, letterSpacing: "-0.01em" }}>
            Flink <span style={{ background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Aroha</span>
          </span>
          <div style={{ display: "flex", gap: "1.25rem", alignItems: "center" }}>
            {[
              { href: "/users", label: "For Users" },
              { href: "/hosts", label: "For Hosts" },
              { href: "/blog", label: "Blog" },
              { href: "/changelog", label: "Changelog" },
            ].map(({ href, label }) => (
              <Link key={href} href={href}>
                <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, cursor: "pointer" }} className="hidden sm:inline hover:!text-white transition-colors">
                  {label}
                </span>
              </Link>
            ))}
            <Link href="/auth/login">
              <button style={{ background: GRAD, border: 0, color: "#fff", fontWeight: 700, padding: "0.5rem 1.25rem", borderRadius: 999, fontSize: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(255,61,109,0.3)" }}>
                Sign In →
              </button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "5rem 1.5rem 4rem", textAlign: "center", position: "relative" }}>
        {/* Background orbs */}
        <div style={{ position: "absolute", top: "-10%", left: "10%", width: "40vw", height: "40vw", borderRadius: "50%", background: "radial-gradient(circle, rgba(255,138,0,0.10) 0%, transparent 70%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: 0, right: "5%", width: "35vw", height: "35vw", borderRadius: "50%", background: "radial-gradient(circle, rgba(209,0,255,0.08) 0%, transparent 70%)", pointerEvents: "none" }} />

        {/* Large brand logo — hero centrepiece */}
        <div style={{ position: "relative", zIndex: 1, marginBottom: "2.5rem", display: "flex", justifyContent: "center" }}>
          <img
            src="/logo-brand-nobg.png"
            alt="Flink Aroha"
            style={{
              width: "100%",
              maxWidth: 520,
              objectFit: "contain",
              display: "block",
              filter: "drop-shadow(0 0 48px rgba(255,138,0,0.30)) drop-shadow(0 0 96px rgba(209,0,255,0.18))",
            }}
          />
        </div>

        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,138,0,0.08)", border: "1px solid rgba(255,138,0,0.25)", borderRadius: 999, padding: "0.35rem 1rem", marginBottom: "2rem" }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#FF8A00", display: "inline-block", boxShadow: "0 0 8px #FF8A00" }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "#FF8A00" }}>Now live — Real-time video connections</span>
        </div>

        <h1 style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)", fontWeight: 900, lineHeight: 1.1, marginBottom: "1.5rem" }}>
          Real-Time Video Calling
          <br />
          <GradientText>&amp; Live Interaction</GradientText>
        </h1>
        <p style={{ fontSize: "clamp(1rem, 2vw, 1.25rem)", color: "rgba(255,255,255,0.55)", maxWidth: 580, margin: "0 auto 2.5rem", lineHeight: 1.7 }}>
          Connect face-to-face through HD live video calls. Men spend coins to meet real women; women earn real money from every minute on camera. One free call every day.
        </p>

        <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link href="/guest-call">
            <button
              onClick={() => trackEvent("cta_click", { source: "landing_hero", cta: "start_free_call" })}
              style={{ background: GRAD, border: 0, color: "#fff", fontWeight: 800, padding: "1rem 2rem", borderRadius: 999, fontSize: 16, cursor: "pointer", boxShadow: "0 8px 32px rgba(255,61,109,0.4)", transition: "transform 0.2s" }}
              onMouseOver={(e) => (e.currentTarget.style.transform = "translateY(-2px)")}
              onMouseOut={(e) => (e.currentTarget.style.transform = "translateY(0)")}>
              Try Free Call →
            </button>
          </Link>
          <Link href="/hosts">
            <button
              onClick={() => trackEvent("cta_click", { source: "landing_hero", cta: "become_host" })}
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", color: "#fff", fontWeight: 600, padding: "1rem 2rem", borderRadius: 999, fontSize: 16, cursor: "pointer" }}>
              Become a Host
            </button>
          </Link>
        </div>

        {/* Stats bar */}
        <div style={{ display: "flex", gap: "2rem", justifyContent: "center", flexWrap: "wrap", marginTop: "4rem", borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "3rem" }}>
          {stats.map(({ value, label }) => (
            <div key={label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: "2rem", fontWeight: 900, background: GRAD_FULL, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{value}</div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", marginTop: 4 }}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "3rem" }}>
          <h2 style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", fontWeight: 800 }}>
            Everything you need to <GradientText>connect</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.45)", marginTop: "0.75rem", fontSize: 16 }}>
            Built for real-time human connection — no filters, no bots, no gimmicks.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "1.25rem" }}>
          {features.map(({ icon: Icon, title, desc, color }) => (
            <div key={title} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 20, padding: "1.75rem", transition: "border-color 0.2s, transform 0.2s" }}
              onMouseOver={(e) => { e.currentTarget.style.borderColor = `${color}40`; e.currentTarget.style.transform = "translateY(-2px)"; }}
              onMouseOut={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)"; e.currentTarget.style.transform = "translateY(0)"; }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "1rem" }}>
                <Icon size={22} color={color} />
              </div>
              <h3 style={{ fontWeight: 700, fontSize: 16, marginBottom: "0.5rem" }}>{title}</h3>
              <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 14, lineHeight: 1.65 }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "3rem" }}>
          <h2 style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", fontWeight: 800 }}>
            How it <GradientText>works</GradientText>
          </h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "2rem" }}>
          {/* Men */}
          <div style={{ background: "rgba(255,138,0,0.04)", border: "1px solid rgba(255,138,0,0.15)", borderRadius: 24, padding: "2rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: "1.5rem" }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(255,138,0,0.12)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>👤</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>For Men</div>
                <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 13 }}>Connect with women live</div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
              {howItWorksMen.map((step, i) => (
                <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <CheckCircle2 size={18} color="#FF8A00" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 1.5 }}>{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Women */}
          <div style={{ background: "rgba(255,61,109,0.04)", border: "1px solid rgba(255,61,109,0.15)", borderRadius: 24, padding: "2rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: "1.5rem" }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(255,61,109,0.12)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>💰</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>For Women</div>
                <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 13 }}>Earn real money on your schedule</div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
              {howItWorksFemale.map((step, i) => (
                <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <CheckCircle2 size={18} color="#FF3D6D" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 14, lineHeight: 1.5 }}>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Coin Economy */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 28, padding: "3rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "2rem" }}>
          <div>
            <h2 style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: "0.75rem" }}>
              The <GradientText>Coin Economy</GradientText>
            </h2>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 14, lineHeight: 1.7 }}>
              A transparent, fair system where every coin spent goes back to the community.
            </p>
          </div>
          {[
            { emoji: "🪙", label: "1 Coin = ₹0.40 (host payout rate)" },
            { emoji: "📈", label: "Women earn 40% of call revenue" },
            { emoji: "🎁", label: "30% bonus on first purchase" },
            { emoji: "🔥", label: "5% streak discount for returning buyers" },
            { emoji: "🎯", label: "Level-based call rates for hosts" },
            { emoji: "💳", label: "Payout threshold: 50,000 coins" },
          ].map(({ emoji, label }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 24 }}>{emoji}</span>
              <span style={{ color: "rgba(255,255,255,0.7)", fontSize: 14 }}>{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "4rem 1.5rem 6rem" }}>
        <div style={{ background: "linear-gradient(135deg, rgba(255,138,0,0.08), rgba(255,61,109,0.08), rgba(209,0,255,0.06))", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 28, padding: "4rem 2rem", textAlign: "center" }}>
          <h2 style={{ fontSize: "clamp(1.75rem, 4vw, 2.75rem)", fontWeight: 800, marginBottom: "1rem" }}>
            Ready to <GradientText>connect?</GradientText>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.5)", marginBottom: "2rem", fontSize: 16 }}>
            Join thousands of people already using Flink Aroha. Free to sign up.
          </p>
          <Link href="/guest-call">
            <button
              onClick={() => trackEvent("cta_click", { source: "landing_bottom", cta: "get_started" })}
              style={{ background: GRAD, border: 0, color: "#fff", fontWeight: 800, padding: "1rem 2.5rem", borderRadius: 999, fontSize: 18, cursor: "pointer", boxShadow: "0 8px 32px rgba(255,61,109,0.4)" }}>
              Try Free Call →
            </button>
          </Link>
          <Link href="/hosts">
            <button style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", color: "#fff", fontWeight: 600, padding: "1rem 2rem", borderRadius: 999, fontSize: 16, cursor: "pointer" }}>
              Become a Host
            </button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ borderTop: "1px solid rgba(255,255,255,0.07)", padding: "2.5rem 1.5rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "2rem", marginBottom: "2rem" }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, marginBottom: "0.5rem" }}>
                Flink <span style={{ background: GRAD, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>Aroha</span>
              </div>
              <p style={{ color: "rgba(255,255,255,0.3)", fontSize: 13, lineHeight: 1.6 }}>India's real-time video calling platform.</p>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Platform</div>
              {[{ href: "/users", label: "For Users" }, { href: "/hosts", label: "For Hosts" }, { href: "/blog", label: "Blog" }, { href: "/changelog", label: "Changelog" }].map(({ href, label }) => (
                <Link key={href} href={href}><div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: "0.35rem", cursor: "pointer" }}>{label}</div></Link>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Account</div>
              {[{ href: "/auth/login", label: "Sign In" }, { href: "/auth/login", label: "Create Account" }, { href: "/hosts", label: "Become a Host" }].map(({ href, label }) => (
                <Link key={label} href={href}><div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: "0.35rem", cursor: "pointer" }}>{label}</div></Link>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Contact</div>
              <a href="mailto:support@flinkaroha.com" style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, display: "block", textDecoration: "none" }}>support@flinkaroha.com</a>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Legal</div>
              {[{ href: "/privacy-policy", label: "Privacy Policy" }, { href: "/terms", label: "Terms of Use" }].map(({ href, label }) => (
                <Link key={href} href={href}><div style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginBottom: "0.35rem", cursor: "pointer" }}>{label}</div></Link>
              ))}
            </div>
          </div>
          <div style={{ borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "1.5rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
            <span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)" }}>© 2025 Flink Aroha. All rights reserved.</span>
            <div style={{ display: "flex", gap: "1.25rem" }}>
              <Link href="/privacy-policy"><span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)", cursor: "pointer" }}>Privacy Policy</span></Link>
              <Link href="/terms"><span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)", cursor: "pointer" }}>Terms of Use</span></Link>
            </div>
          </div>
        </div>
      </footer>

    </div>
  );
}
