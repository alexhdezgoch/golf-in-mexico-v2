import { useEffect } from "react";

/**
 * Client-side SEO/meta manager for a route. Sets document.title, meta
 * description, canonical link, and injects JSON-LD schema (cleaned up on
 * unmount / route change).
 *
 * NOTE: this runs in useEffect, so it only benefits crawlers that execute
 * JavaScript (Googlebot, some AI-search bots). JS-less LLM crawlers are served
 * the content directly via /llms.txt and /llms-full.txt.
 */

export const SITE_URL = "https://golf-in-mexico.com";
export const SITE_NAME = "GOLF° IN MEXICO°";

const abs = (url) => (url && url.startsWith("http") ? url : `${SITE_URL}${url || ""}`);

/** Sets (or adds) one <meta>, by property (Open Graph) or by name (Twitter, description). */
const setMeta = (attr, key, content) => {
  if (!content) return;
  let meta = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attr, key);
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", content);
};

// Every page shares through its own card: its title, description and a 1200x630 image (public/og/). Pages without
// a photo of their own use the brand card.
export const DEFAULT_OG_IMAGE = "/og/default.jpg";

export function useSeo({ title, description, canonical, jsonLd, alternates, image, noindex = false } = {}) {
  // Serialize jsonLd for a stable dependency (callers pass fresh literals).
  const jsonLdKey = jsonLd ? JSON.stringify(jsonLd) : "";
  const alternatesKey = alternates ? JSON.stringify(alternates) : "";

  useEffect(() => {
    if (title) document.title = title;

    if (description) {
      let meta = document.querySelector("meta[name='description']");
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "description";
        document.head.appendChild(meta);
      }
      meta.content = description;
    }

    // What messaging apps and social networks show when the page is shared. They read the prerendered HTML, which
    // captures these tags.
    const ogImage = abs(image || DEFAULT_OG_IMAGE);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:url", canonical ? abs(canonical) : undefined);
    setMeta("property", "og:image", ogImage);
    setMeta("property", "og:image:width", "1200");
    setMeta("property", "og:image:height", "630");
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", ogImage);

    // Pages kept out of search results (the legal ones). Removed again on the next page, since this is one document.
    const robots = document.head.querySelector("meta[name='robots']");
    if (noindex) setMeta("name", "robots", "noindex, follow");
    else if (robots) robots.remove();

    if (canonical) {
      let link = document.querySelector("link[rel='canonical']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.appendChild(link);
      }
      link.href = abs(canonical);
    }

    // hreflang alternates — only for routes that exist in more than one language
    // (currently /privacy ↔ /aviso-de-privacidad). Same rule as JSON-LD below:
    // clear whatever is in the document first. Without this, hydrating a
    // prerendered page would DOUBLE the baked-in tags, and navigating away from
    // /privacy would leave its alternates behind on a single-language route.
    document
      .querySelectorAll("link[rel='alternate'][hreflang]")
      .forEach((el) => el.remove());
    const altEls = (alternates || []).map(({ hrefLang, href }) => {
      const link = document.createElement("link");
      link.rel = "alternate";
      link.hreflang = hrefLang;
      link.href = abs(href);
      document.head.appendChild(link);
      return link;
    });

    const schemas = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];
    // Drop any JSON-LD already in the document (e.g. injected at build time by the
    // prerenderer) before adding this route's, so hydration doesn't duplicate it.
    if (schemas.length) {
      document
        .querySelectorAll("script[type='application/ld+json']")
        .forEach((el) => el.remove());
    }
    const els = schemas.map((schema) => {
      const el = document.createElement("script");
      el.type = "application/ld+json";
      el.text = JSON.stringify(schema);
      document.head.appendChild(el);
      return el;
    });
    return () => [...els, ...altEls].forEach((el) => el.remove());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, canonical, jsonLdKey, alternatesKey, image, noindex]);
}

// ── Schema builders (all URLs absolute, on golf-in-mexico.com) ──────────────

export const orgSchema = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#org`,
  name: SITE_NAME,
  alternateName: "Golf in Mexico",
  url: SITE_URL,
  logo: `${SITE_URL}/logo-wordmark.png`,
  description:
    "GOLF° IN MEXICO° curates the best golf experiences in Mexico. It combines verified, up-to-date course intelligence with insider access built inside professional golf. It is led by sports agent Pablo De La Mora (five years inside PGA Tour, LIV Golf, LPGA and WTA events) and José Cristóbal Islas, a four-time Mexican Tour winner with 24 years as a tour pro, who have personally played and filmed the country’s best and hardest-to-access courses. Together, they curate every detail of each group’s trip around regional insights, insider perks on tee times and rates, and the highest-value courses—with free planning until it’s right, and direct booking and payment with the hotels, villas and courses themselves.",
  founder: [
    {
      "@type": "Person",
      name: "Pablo De La Mora",
      sameAs: ["https://www.instagram.com/pablodlmc/", "https://www.linkedin.com/in/pablodlm/"],
    },
    {
      "@type": "Person",
      name: "José Islas",
      sameAs: ["https://www.instagram.com/joseislasgolf/"],
    },
  ],
  // The brand's own profiles. The founders' personal ones belong to their
  // Person entries above, so the organization isn't confused with them.
  sameAs: [
    "https://www.instagram.com/golf.inmexico/",
    "https://www.facebook.com/people/Golf-In-Mexico/61590265455260/",
    "https://www.linkedin.com/company/golfinmexico/",
    "https://www.youtube.com/@golf.inmexico",
    // The reviews profile (2026-11-22). Its rating stays off this schema: Google does not take third-party reviews marked up on the business's own site.
    "https://www.trustpilot.com/review/golf-in-mexico.com",
  ],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer service",
    email: "hello@golf-in-mexico.com",
    telephone: "+52 720 677 4653",
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: "Mexico City",
    addressCountry: "MX",
  },
});

export const webSiteSchema = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  alternateName: "Golf in Mexico",
  url: SITE_URL,
});

export const breadcrumbSchema = (items = []) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.name,
    item: abs(it.path),
  })),
});

/**
 * VideoObject for an embedded YouTube film.
 *
 * NOTE: Google only awards a video rich result when the video is the main
 * content of the page AND the video itself is publicly indexable. An UNLISTED
 * YouTube video cannot rank and cannot be surfaced — the markup is still valid
 * and harmless, but it earns nothing until the upload is switched to Public.
 */
export const videoSchema = ({
  name,
  description,
  videoId,
  thumbnailUrl,
  uploadDate,
  durationSec,
}) => ({
  "@context": "https://schema.org",
  "@type": "VideoObject",
  name,
  ...(description ? { description } : {}),
  ...(thumbnailUrl ? { thumbnailUrl: abs(thumbnailUrl) } : {}),
  ...(uploadDate ? { uploadDate } : {}),
  ...(durationSec ? { duration: `PT${durationSec}S` } : {}),
  embedUrl: `https://www.youtube.com/embed/${videoId}`,
  publisher: {
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: { "@type": "ImageObject", url: `${SITE_URL}/logo-wordmark.png` },
  },
});

export const faqSchema = (faqs = []) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

/**
 * Build the author value for Article schema.
 *
 * A Person entity is only worth emitting if it can be resolved to a real,
 * identifiable person — a bare name with no bio, profile or link is a weaker
 * claim than naming the organization. So a full canonical author (see
 * data/authors.js) gets url/image/sameAs/jobTitle attached; anything else falls
 * back to the Organization.
 */
const authorEntity = (a) => ({
  "@type": "Person",
  name: a.name,
  ...(a.jobTitle ? { jobTitle: a.jobTitle } : {}),
  ...(a.description ? { description: a.description } : {}),
  ...(a.path ? { url: abs(a.path) } : {}),
  ...(a.image ? { image: abs(a.image) } : {}),
  ...(a.sameAs?.length ? { sameAs: a.sameAs } : {}),
  ...(a.knowsAbout?.length ? { knowsAbout: a.knowsAbout } : {}),
});

export const articleSchema = ({
  headline,
  description,
  path,
  image,
  author,
  authors,
  datePublished,
  dateModified,
}) => {
  const people = (authors?.length ? authors : author ? [author] : []).filter(
    (a) => a?.type === "Person" && a?.name
  );
  return {
  "@context": "https://schema.org",
  "@type": "Article",
  headline,
  ...(description ? { description } : {}),
  ...(image ? { image: abs(image) } : {}),
  author: people.length
    ? (people.length === 1 ? authorEntity(people[0]) : people.map(authorEntity))
    : { "@type": "Organization", name: SITE_NAME },
  publisher: {
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: { "@type": "ImageObject", url: `${SITE_URL}/logo-wordmark.png` },
  },
  ...(path ? { mainEntityOfPage: abs(path) } : {}),
  ...(datePublished ? { datePublished } : {}),
  ...(dateModified ? { dateModified } : {}),
  };
};
