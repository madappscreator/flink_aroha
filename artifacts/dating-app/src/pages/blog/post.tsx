import { useParams, Link } from "wouter";
import { useSEO } from "@/lib/seo";
import { LandingNav, LandingFooter } from "@/components/landing-nav";
import { getBlogPost, BLOG_POSTS } from "./data";
import { trackEvent } from "@/lib/analytics";
import { useEffect } from "react";

const BRAND_BG = "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)";
const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";
const GRAD_FULL = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

function parseContent(content: string): React.ReactNode[] {
  return content.split("\n").map((line, i) => {
    if (!line.trim()) return <br key={i} />;

    const parsed = line
      .split(/(\*\*[^*]+\*\*)/)
      .map((part, j) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={j}>{part.slice(2, -2)}</strong>;
        }
        return part;
      });

    if (line.startsWith("• ")) {
      return (
        <li
          key={i}
          style={{
            color: "rgba(255,255,255,0.7)",
            fontSize: 16,
            lineHeight: 1.7,
            marginBottom: "0.4rem",
            listStyle: "none",
            paddingLeft: "1.25rem",
            position: "relative",
          }}
        >
          <span
            style={{
              position: "absolute",
              left: 0,
              background: GRAD,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            ›
          </span>
          {parsed.map((p, j) =>
            typeof p === "string" ? p.replace(/^•\s/, "") : p
          )}
        </li>
      );
    }

    return (
      <p
        key={i}
        style={{
          color: "rgba(255,255,255,0.65)",
          fontSize: 16,
          lineHeight: 1.8,
          marginBottom: "0.75rem",
        }}
      >
        {parsed}
      </p>
    );
  });
}

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const post = getBlogPost(slug ?? "");

  useSEO(
    post
      ? {
          title: `${post.title} | Flink Aroha Blog`,
          description: post.description,
          keywords: post.keywords,
          path: `/blog/${post.slug}`,
          ogType: "article",
        }
      : {
          title: "Post Not Found | Flink Aroha Blog",
          description: "This blog post could not be found.",
        }
  );

  useEffect(() => {
    if (post) trackEvent("blog_post_view", { slug: post.slug });
  }, [post]);

  if (!post) {
    return (
      <div style={{ background: BRAND_BG, minHeight: "100vh", fontFamily: "'Outfit', sans-serif", color: "#fff" }}>
        <LandingNav />
        <div style={{ maxWidth: 720, margin: "6rem auto", padding: "0 1.5rem", textAlign: "center" }}>
          <p style={{ fontSize: "3rem", marginBottom: "1rem" }}>📭</p>
          <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Post Not Found</h1>
          <p style={{ color: "rgba(255,255,255,0.5)", marginTop: "1rem" }}>
            This article doesn't exist. Browse all our articles below.
          </p>
          <Link href="/blog">
            <button
              style={{
                marginTop: "2rem",
                background: GRAD,
                border: 0,
                color: "#fff",
                fontWeight: 700,
                padding: "0.75rem 2rem",
                borderRadius: 999,
                cursor: "pointer",
              }}
            >
              ← Back to Blog
            </button>
          </Link>
        </div>
        <LandingFooter />
      </div>
    );
  }

  const otherPosts = BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <div style={{ background: BRAND_BG, minHeight: "100vh", fontFamily: "'Outfit', sans-serif", color: "#fff" }}>
      <LandingNav />

      {/* Article */}
      <article style={{ maxWidth: 760, margin: "0 auto", padding: "4rem 1.5rem 3rem" }}>
        {/* Back */}
        <Link href="/blog">
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "rgba(255,255,255,0.45)",
              fontSize: 14,
              cursor: "pointer",
              marginBottom: "2.5rem",
            }}
            className="hover:!text-white transition-colors"
          >
            ← Blog
          </span>
        </Link>

        {/* Category + meta */}
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: "1.25rem", flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "#FF8A00",
              background: "rgba(255,138,0,0.12)",
              padding: "0.25rem 0.75rem",
              borderRadius: 999,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {post.category}
          </span>
          <span style={{ fontSize: 13, color: "rgba(255,255,255,0.35)" }}>{post.publishDate}</span>
          <span style={{ fontSize: 13, color: "rgba(255,255,255,0.35)" }}>·</span>
          <span style={{ fontSize: 13, color: "rgba(255,255,255,0.35)" }}>{post.readTime}</span>
        </div>

        {/* H1 */}
        <h1
          style={{
            fontSize: "clamp(1.75rem, 4vw, 2.75rem)",
            fontWeight: 900,
            lineHeight: 1.15,
            marginBottom: "1.25rem",
          }}
        >
          {post.title}
        </h1>

        {/* Description */}
        <p
          style={{
            fontSize: "1.1rem",
            color: "rgba(255,255,255,0.55)",
            lineHeight: 1.7,
            marginBottom: "3rem",
            paddingBottom: "2rem",
            borderBottom: "1px solid rgba(255,255,255,0.07)",
          }}
        >
          {post.description}
        </p>

        {/* Sections */}
        <div style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
          {post.sections.map((section, i) => {
            if (section.type === "intro") {
              return (
                <div key={i}>
                  {parseContent(section.content)}
                </div>
              );
            }

            if (section.type === "h2") {
              return (
                <div key={i}>
                  <h2
                    style={{
                      fontSize: "clamp(1.2rem, 2.5vw, 1.6rem)",
                      fontWeight: 800,
                      marginBottom: "1rem",
                      background: GRAD_FULL,
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      backgroundClip: "text",
                      display: "inline-block",
                    }}
                  >
                    {section.heading}
                  </h2>
                  <div>{parseContent(section.content)}</div>
                </div>
              );
            }

            if (section.type === "cta") {
              return (
                <div
                  key={i}
                  style={{
                    background:
                      "linear-gradient(135deg, rgba(255,138,0,0.08), rgba(255,61,109,0.08))",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 20,
                    padding: "2.5rem",
                    textAlign: "center",
                    marginTop: "1rem",
                  }}
                >
                  <p style={{ color: "rgba(255,255,255,0.6)", marginBottom: "1.25rem", fontSize: 15 }}>
                    Ready to get started? It takes less than 2 minutes.
                  </p>
                  <Link href={section.ctaHref}>
                    <button
                      onClick={() => trackEvent("blog_cta_click", { slug: post.slug })}
                      style={{
                        background: GRAD,
                        border: 0,
                        color: "#fff",
                        fontWeight: 800,
                        padding: "0.9rem 2.25rem",
                        borderRadius: 999,
                        fontSize: 16,
                        cursor: "pointer",
                        boxShadow: "0 8px 28px rgba(255,61,109,0.35)",
                      }}
                    >
                      {section.ctaText}
                    </button>
                  </Link>
                </div>
              );
            }

            return null;
          })}
        </div>
      </article>

      {/* Related posts */}
      {otherPosts.length > 0 && (
        <section
          style={{
            maxWidth: 760,
            margin: "0 auto",
            padding: "0 1.5rem 5rem",
          }}
        >
          <h2
            style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              marginBottom: "1.25rem",
              borderTop: "1px solid rgba(255,255,255,0.07)",
              paddingTop: "2.5rem",
            }}
          >
            More Articles
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
            {otherPosts.map((p) => (
              <Link key={p.slug} href={`/blog/${p.slug}`}>
                <div
                  style={{
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(255,255,255,0.07)",
                    borderRadius: 16,
                    padding: "1.5rem",
                    cursor: "pointer",
                    transition: "border-color 0.2s, transform 0.2s",
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.borderColor = "rgba(255,138,0,0.3)";
                    e.currentTarget.style.transform = "translateY(-2px)";
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  <span style={{ fontSize: 24, display: "block", marginBottom: "0.75rem" }}>{p.coverEmoji}</span>
                  <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: "0.5rem", lineHeight: 1.35 }}>{p.title}</h3>
                  <span style={{ fontSize: 13, color: "#FF8A00" }}>Read →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <LandingFooter />
    </div>
  );
}
