import { Link } from "wouter";
import { useSEO } from "@/lib/seo";
import { LandingNav, LandingFooter } from "@/components/landing-nav";
import { BLOG_POSTS } from "./data";
import { trackEvent } from "@/lib/analytics";

const BRAND_BG = "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)";
const GRAD = "linear-gradient(135deg, #FF8A00, #FF3D6D)";
const GRAD_FULL = "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)";

const CATEGORY_COLORS: Record<string, string> = {
  Reviews: "#FF8A00",
  Earning: "#FF3D6D",
  Guides: "#D100FF",
};

export default function BlogIndex() {
  useSEO({
    title: "Blog — Video Calling Tips, Earning Guides & App Reviews | Flink Aroha",
    description:
      "Read expert articles on video calling apps, earning money from live chat, random video chat tips, and more on the Flink Aroha blog.",
    keywords:
      "video calling blog, earn money video call, random video chat guide, live video chat tips india",
    path: "/blog",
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
          padding: "4rem 1.5rem 3rem",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(255,138,0,0.08)",
            border: "1px solid rgba(255,138,0,0.25)",
            borderRadius: 999,
            padding: "0.35rem 1rem",
            marginBottom: "1.5rem",
          }}
        >
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              background: GRAD_FULL,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Resources & Guides
          </span>
        </div>
        <h1
          style={{
            fontSize: "clamp(2rem, 5vw, 3.5rem)",
            fontWeight: 900,
            lineHeight: 1.15,
            marginBottom: "1rem",
          }}
        >
          The Flink Aroha{" "}
          <span
            style={{
              background: GRAD_FULL,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Blog
          </span>
        </h1>
        <p
          style={{
            color: "rgba(255,255,255,0.5)",
            fontSize: "clamp(1rem, 1.5vw, 1.15rem)",
            maxWidth: 520,
            margin: "0 auto",
            lineHeight: 1.7,
          }}
        >
          Tips, guides, and insights on video calling, earning money online, and
          building real connections in India.
        </p>
      </section>

      {/* Posts grid */}
      <section
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "2rem 1.5rem 6rem",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
          gap: "1.5rem",
        }}
      >
        {BLOG_POSTS.map((post) => {
          const categoryColor = CATEGORY_COLORS[post.category] ?? "#FF8A00";
          return (
            <Link key={post.slug} href={`/blog/${post.slug}`}>
              <article
                onClick={() =>
                  trackEvent("blog_post_click", { slug: post.slug })
                }
                style={{
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.07)",
                  borderRadius: 20,
                  padding: "2rem",
                  cursor: "pointer",
                  transition: "border-color 0.2s, transform 0.2s",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                  height: "100%",
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.borderColor = `${categoryColor}40`;
                  e.currentTarget.style.transform = "translateY(-3px)";
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.borderColor =
                    "rgba(255,255,255,0.07)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                {/* Cover emoji */}
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    background: `${categoryColor}18`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 28,
                  }}
                >
                  {post.coverEmoji}
                </div>

                {/* Meta */}
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: categoryColor,
                      background: `${categoryColor}15`,
                      padding: "0.2rem 0.65rem",
                      borderRadius: 999,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    {post.category}
                  </span>
                  <span
                    style={{ fontSize: 12, color: "rgba(255,255,255,0.3)" }}
                  >
                    {post.readTime}
                  </span>
                </div>

                {/* Title */}
                <h2
                  style={{
                    fontSize: "clamp(1rem, 1.5vw, 1.2rem)",
                    fontWeight: 700,
                    lineHeight: 1.35,
                    margin: 0,
                  }}
                >
                  {post.title}
                </h2>

                {/* Description */}
                <p
                  style={{
                    color: "rgba(255,255,255,0.45)",
                    fontSize: 14,
                    lineHeight: 1.65,
                    flexGrow: 1,
                  }}
                >
                  {post.description}
                </p>

                {/* Read more */}
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: categoryColor,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  Read article →
                </div>
              </article>
            </Link>
          );
        })}
      </section>

      <LandingFooter />
    </div>
  );
}
