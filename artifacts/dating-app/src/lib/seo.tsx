import { useEffect } from "react";

const DEFAULT_TITLE = "Flink Aroha — Real-Time Video Calling App";
const DEFAULT_DESC =
  "Join Flink Aroha for live HD video calls. Connect with real people instantly, earn money as a host, or try a free random video chat online.";
const OG_IMAGE = "/opengraph.jpg";
const BASE_URL = "https://flinkaroha.replit.app";

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  ogImage?: string;
  path?: string;
  ogType?: string;
}

function setMetaTag(attrKey: string, attrVal: string, content: string) {
  let el = document.querySelector(
    `meta[${attrKey}="${attrVal}"]`
  ) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrKey, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(url: string) {
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", url);
}

export function useSEO({
  title,
  description,
  keywords,
  ogImage,
  path,
  ogType = "website",
}: SEOProps = {}) {
  const finalTitle = title ?? DEFAULT_TITLE;
  const finalDesc = description ?? DEFAULT_DESC;
  const finalImage = ogImage
    ? ogImage.startsWith("http")
      ? ogImage
      : `${BASE_URL}${ogImage}`
    : `${BASE_URL}${OG_IMAGE}`;
  const finalUrl = path ? `${BASE_URL}${path}` : BASE_URL;

  useEffect(() => {
    document.title = finalTitle;

    setMetaTag("name", "description", finalDesc);
    if (keywords) setMetaTag("name", "keywords", keywords);

    setMetaTag("property", "og:title", finalTitle);
    setMetaTag("property", "og:description", finalDesc);
    setMetaTag("property", "og:image", finalImage);
    setMetaTag("property", "og:url", finalUrl);
    setMetaTag("property", "og:type", ogType);
    setMetaTag("property", "og:site_name", "Flink Aroha");

    setMetaTag("name", "twitter:card", "summary_large_image");
    setMetaTag("name", "twitter:title", finalTitle);
    setMetaTag("name", "twitter:description", finalDesc);
    setMetaTag("name", "twitter:image", finalImage);

    setCanonical(finalUrl);

    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [finalTitle, finalDesc, keywords, finalImage, finalUrl, ogType]);
}
