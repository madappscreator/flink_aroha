import { Link, useLocation } from "wouter";

const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";

export function LandingNav() {
  const [location] = useLocation();

  const links = [
    { href: "/users", label: "For Users" },
    { href: "/hosts", label: "For Hosts" },
    { href: "/blog", label: "Blog" },
  ];

  return (
    <nav
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        background: "rgba(10,0,21,0.92)",
        backdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "0 1.5rem",
          height: 64,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Link href="/landing">
          <span
            style={{ fontWeight: 800, fontSize: 18, cursor: "pointer", letterSpacing: "-0.01em", color: "#fff" }}
          >
            Flink{" "}
            <span
              style={{
                background: GRAD,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              Aroha
            </span>
          </span>
        </Link>

        <div style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}>
          {links.map(({ href, label }) => {
            const active = location === href;
            return (
              <Link key={href} href={href}>
                <span
                  style={{
                    color: active ? "#fff" : "rgba(255,255,255,0.5)",
                    fontSize: 14,
                    cursor: "pointer",
                    fontWeight: active ? 600 : 400,
                    transition: "color 0.2s",
                  }}
                  className="hidden sm:inline hover:!text-white"
                >
                  {label}
                </span>
              </Link>
            );
          })}
          <Link href="/auth/login">
            <button
              style={{
                background: GRAD,
                border: 0,
                color: "#fff",
                fontWeight: 700,
                padding: "0.5rem 1.25rem",
                borderRadius: 999,
                fontSize: 14,
                cursor: "pointer",
                boxShadow: "0 4px 16px rgba(255,61,109,0.35)",
              }}
            >
              Sign In →
            </button>
          </Link>
        </div>
      </div>
    </nav>
  );
}

export function LandingFooter() {
  return (
    <footer
      style={{
        borderTop: "1px solid rgba(255,255,255,0.07)",
        padding: "3rem 1.5rem 2rem",
        background: "rgba(0,0,0,0.3)",
        color: "#fff",
      }}
    >
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "2rem",
            marginBottom: "2.5rem",
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 16, marginBottom: "0.75rem" }}>
              Flink{" "}
              <span
                style={{
                  background: GRAD,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                Aroha
              </span>
            </div>
            <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 13, lineHeight: 1.65 }}>
              India's real-time video calling & earning platform.
            </p>
          </div>

          <div>
            <div
              style={{
                fontWeight: 600,
                fontSize: 12,
                color: "rgba(255,255,255,0.4)",
                marginBottom: "0.75rem",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Platform
            </div>
            {[
              { href: "/landing", label: "Home" },
              { href: "/users", label: "For Users" },
              { href: "/hosts", label: "For Hosts" },
              { href: "/blog", label: "Blog" },
              { href: "/changelog", label: "Changelog" },
            ].map(({ href, label }) => (
              <Link key={label} href={href}>
                <div
                  style={{
                    color: "rgba(255,255,255,0.4)",
                    fontSize: 13,
                    marginBottom: "0.4rem",
                    cursor: "pointer",
                    transition: "color 0.2s",
                  }}
                  className="hover:!text-white"
                >
                  {label}
                </div>
              </Link>
            ))}
          </div>

          <div>
            <div
              style={{
                fontWeight: 600,
                fontSize: 12,
                color: "rgba(255,255,255,0.4)",
                marginBottom: "0.75rem",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Account
            </div>
            {[
              { label: "Sign In", href: "/auth/login" },
              { label: "Create Account", href: "/auth/login" },
              { label: "Become a Host", href: "/hosts" },
            ].map(({ label, href }) => (
              <Link key={label} href={href}>
                <div
                  style={{
                    color: "rgba(255,255,255,0.4)",
                    fontSize: 13,
                    marginBottom: "0.4rem",
                    cursor: "pointer",
                    transition: "color 0.2s",
                  }}
                  className="hover:!text-white"
                >
                  {label}
                </div>
              </Link>
            ))}
          </div>

          <div>
            <div
              style={{
                fontWeight: 600,
                fontSize: 12,
                color: "rgba(255,255,255,0.4)",
                marginBottom: "0.75rem",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Support
            </div>
            <a
              href="mailto:support@flinkaroha.com"
              style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, display: "block", marginBottom: "0.4rem", textDecoration: "none" }}
              className="hover:!text-white transition-colors"
            >
              support@flinkaroha.com
            </a>
          </div>
        </div>

        <div
          style={{
            borderTop: "1px solid rgba(255,255,255,0.07)",
            paddingTop: "1.5rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)" }}>
            © 2025 Flink Aroha. All rights reserved.
          </span>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.25)" }}>
            Real-Time Video Calling & Earning App · India
          </span>
        </div>
      </div>
    </footer>
  );
}
