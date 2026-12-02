import { useState, useEffect, useRef } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { getArticleBySlug, getRelatedArticles, ARTICLES } from "@/data/articles";
import { authorByName } from "@/data/authors";
import { useSeo, articleSchema, breadcrumbSchema, faqSchema } from "@/hooks/useSeo";

// Articles with a social card of their own in public/og; the rest share with the brand card.
const OG_ARTICLES = ["the-bachelor-trip-cabo", "how-to-plan-a-golf-trip-to-mexico"];
import { trackLead } from "@/lib/analytics";
import { useHubspotForm } from "@/hooks/useHubspotForm";
import { FORM_KEYS } from "@/config/hubspot";
import ConsentNotice from "@/components/ConsentNotice";

const Badge = ({ children, variant = "default" }) => {
  const cls =
    variant === "property"
      ? "bg-gold text-ink"
      : variant === "outline"
      ? "bg-cream text-ink border border-ink/20"
      : variant === "ink"
      ? "bg-ink text-cream"
      : "bg-ink/8 text-ink";
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full font-mono text-[9px] uppercase tracking-wide-editorial ${cls}`}>
      {children}
    </span>
  );
};

/* ----------------------------- BREADCRUMB ----------------------------- */

const Breadcrumb = ({ destination, destinationLabel, title }) => (
  <nav
    aria-label="Breadcrumb"
    data-testid="article-breadcrumb"
    className="font-mono text-[10px] uppercase tracking-wide-editorial text-muted"
  >
    <ol className="flex flex-wrap items-center gap-2">
      <li>
        <Link to="/journal" className="hover:text-ink transition-colors">Golf in Mexico</Link>
      </li>
      <li aria-hidden>›</li>
      <li>
        <Link to={`/journal?destination=${destination}`} className="hover:text-ink transition-colors">
          {destinationLabel}
        </Link>
      </li>
      <li aria-hidden>›</li>
      <li className="text-ink/85 truncate max-w-[200px] md:max-w-none">{title}</li>
    </ol>
  </nav>
);

/* ------------------------------- INLINE CTA ------------------------------- */

const InlineCTA = ({ destinationLabel, testId }) => (
  <aside
    data-testid={testId}
    className="my-10 md:my-14 rounded-3xl border border-ink/15 bg-cream p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
  >
    <div>
      <span className="font-mono text-[10px] uppercase tracking-wide-editorial text-gold">
        — Ready to play
      </span>
      <h4 className="mt-2 font-display font-light text-ink text-2xl md:text-3xl leading-tight tracking-tight">
        Ready to plan your <span className="italic">{destinationLabel}</span> trip?
      </h4>
    </div>
    <div className="flex flex-col sm:flex-row gap-3 shrink-0">
      <button
        type="button"
        data-testid={`${testId}-whatsapp`}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-forest text-cream px-5 py-3 font-mono text-[10px] uppercase tracking-wide-editorial hover:bg-ink transition-colors"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.52 3.48A11.78 11.78 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.32-1.66a11.9 11.9 0 0 0 5.74 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.79h-.01a9.89 9.89 0 0 1-5.04-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.85 9.85 0 0 1-1.5-5.24c0-5.45 4.43-9.88 9.9-9.88 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.45 9.87-9.9 9.87Z" />
        </svg>
        WhatsApp
      </button>
      <button
        type="button"
        data-testid={`${testId}-tripplanner`}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-ink text-cream px-5 py-3 font-mono text-[10px] uppercase tracking-wide-editorial hover:bg-gold hover:text-ink transition-colors"
      >
        Trip Planner →
      </button>
    </div>
  </aside>
);

/* ----------------------------- BODY RENDERER ----------------------------- */

// Inline markdown links: "[text](/path)" → <Link>. Internal paths only.
// "[VERIFICAR …]" notes render highlighted so drafts show what still needs confirming; a published article has none.
const renderInline = (text) => {
  if (text && text.includes("[VERIFICAR")) {
    return text.split(/(\[VERIFICAR[^\]]*\])/g).map((part, i) =>
      part.startsWith("[VERIFICAR") ? (
        <mark key={`v${i}`} className="bg-[#fff1a8] text-ink px-1 rounded-sm font-mono text-[0.78em] tracking-normal">{part}</mark>
      ) : (
        <span key={`t${i}`}>{renderLinks(part)}</span>
      ),
    );
  }
  return renderLinks(text);
};

const renderLinks = (text) => {
  if (!text || !text.includes("](")) return text;
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!m) return part;
    const [, label, href] = m;
    if (!href.startsWith("/")) return label;
    return (
      <Link key={i} to={href} className="underline decoration-gold/60 underline-offset-4 hover:text-gold transition-colors">
        {label}
      </Link>
    );
  });
};

const Body = ({ blocks, destinationLabel }) => {
  // Count H2s for inline CTA placement after #2 and #4
  let h2Count = 0;

  return (
    <div className="max-w-[680px] mx-auto px-6 md:px-0 font-body text-ink/85 text-base leading-[1.75]">
      {blocks.map((block, i) => {
        if (block.type === "h2") {
          h2Count += 1;
          const node = (
            <h2
              key={i}
              id={block.id}
              className="mt-10 md:mt-14 mb-4 scroll-mt-28 font-display font-normal text-ink text-[22px] md:text-[26px] leading-tight tracking-tight"
            >
              {block.text}
            </h2>
          );
          // Inject inline CTA after second and fourth H2
          if (h2Count === 2 || h2Count === 4) {
            return (
              <div key={`wrap-${i}`}>
                {node}
              </div>
            );
          }
          return node;
        }
        if (block.type === "h3") {
          return (
            <h3
              key={i}
              className="mt-8 mb-3 font-body font-medium text-ink text-base md:text-[17px] tracking-tight"
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === "image") {
          // Edge-to-edge editorial image (breaks the 680px column)
          return (
            <figure key={i} className="my-12 md:my-16 -mx-6 md:-mx-[calc((100vw-680px)/2-60px)] md:max-w-[1200px] md:mx-auto">
              <div className="relative bg-forest overflow-hidden rounded-sm aspect-[16/10]">
                <img
                  src={block.src}
                  alt={block.alt || block.caption || ""}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              {block.caption && (
                <figcaption className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/55 italic">
                  {block.caption}
                </figcaption>
              )}
            </figure>
          );
        }
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={i}
              className={`mt-4 space-y-2.5 pl-5 max-w-[680px] ${block.ordered ? "list-decimal" : "list-disc"} marker:text-gold`}
            >
              {block.items.map((item, j) => (
                <li key={j} className="pl-1.5">
                  {item.title ? (
                    <>
                      <span className="font-medium text-ink">{item.title}</span>
                      {item.text ? <> — {renderInline(item.text)}</> : null}
                    </>
                  ) : (
                    renderInline(item.text || item)
                  )}
                </li>
              ))}
            </ListTag>
          );
        }
        if (block.type === "columns") {
          return (
            <div key={i} className="my-10 md:my-14 grid grid-cols-1 sm:grid-cols-3 gap-8 sm:gap-6 max-w-[680px]">
              {block.columns.map((col, j) => (
                <div key={j}>
                  <h4 className="pb-3 mb-4 border-b-2 border-gold font-mono text-[10px] uppercase tracking-wide-editorial text-gold">
                    {col.heading}
                  </h4>
                  <ul className="space-y-4">
                    {col.items.map((item, k) => (
                      <li key={k}>
                        <p className="font-display text-ink text-base leading-snug">{item.title}</p>
                        {item.note && (
                          <p className="mt-0.5 font-body font-light text-ink/60 text-sm leading-snug">{item.note}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          );
        }
        if (block.type === "priceCards") {
          return (
            <div key={i} className="my-10 md:my-14 grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5 max-w-[680px]">
              {block.items.map((item, j) => (
                <div key={j} className="rounded-2xl border border-ink/15 bg-cream border-t-2 border-t-gold p-5 md:p-6">
                  <p className="font-display text-ink text-lg leading-snug">{item.title}</p>
                  {item.tag && (
                    <span className="mt-2 inline-flex items-center px-2.5 py-1 rounded-full bg-ink/8 text-ink font-mono text-[9px] uppercase tracking-wide-editorial">
                      {item.tag}
                    </span>
                  )}
                  {item.price && (
                    <p className="mt-3 font-display font-light text-ink text-2xl md:text-[26px] leading-none tracking-tight">
                      {item.price}
                    </p>
                  )}
                  {item.unit && (
                    <p className="mt-1.5 font-mono text-[9px] uppercase tracking-wide-editorial text-ink/55">{item.unit}</p>
                  )}
                  {item.note && (
                    <p className="mt-3 font-body font-light text-ink/70 text-sm leading-[1.6]">{item.note}</p>
                  )}
                </div>
              ))}
            </div>
          );
        }
        if (block.type === "packages") {
          // A comparison of stay and play packages: a table from md up, one card per package on phones. The total per person is the number readers scan for.
          const total = (row, big) =>
            row.total ? (
              <span className={`font-display text-ink tabular-nums ${big ? "text-[28px] leading-none" : "text-xl"}`}>
                <span className="font-mono text-[9px] uppercase tracking-wide-editorial text-ink/55 mr-1.5 align-middle">from</span>
                {row.total}
              </span>
            ) : (
              <Link to="/trip-builder" className="font-mono text-[10px] uppercase tracking-wide-editorial text-ink underline decoration-gold/60 underline-offset-4">Ask us →</Link>
            );
          return (
            <figure key={i} data-testid={`article-packages-${i}`} className="my-10 md:my-12 max-w-[680px]">
              {block.caption && (
                <figcaption className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/55">{block.caption}</figcaption>
              )}
              <div className="hidden md:block border border-ink/15 rounded-sm overflow-hidden">
                <table className="w-full border-collapse text-sm">
                  <thead className="bg-ink/5">
                    <tr>
                      {["Where you stay", "Courses", "Stay", "Golf", "Total per person"].map((c, j) => (
                        <th key={c} scope="col" className={`px-4 py-3 font-mono font-normal text-[10px] uppercase tracking-wide-editorial text-ink/60 whitespace-nowrap ${j >= 2 ? "text-right" : "text-left"}`}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-t border-ink/10 align-top">
                        <td className="px-4 py-4 min-w-[11rem]">
                          <p className="font-display text-ink text-base leading-snug">{row.stay}</p>
                          {row.detail && <p className="mt-0.5 font-body font-light text-ink/60 text-xs">{row.detail}</p>}
                          {row.tag && <span className="mt-2 inline-flex px-2 py-0.5 rounded-full bg-gold text-ink font-mono text-[9px] uppercase tracking-wide-editorial">{row.tag}</span>}
                        </td>
                        <td className="px-4 py-4 font-body font-light text-ink/75 leading-[1.55]">{row.courses}</td>
                        <td className="px-4 py-4 text-right tabular-nums text-ink/75 whitespace-nowrap">{row.stayPrice}</td>
                        <td className="px-4 py-4 text-right tabular-nums text-ink/75">{row.golf}</td>
                        <td className="px-4 py-4 text-right whitespace-nowrap bg-gold/10">{total(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden space-y-3">
                {block.rows.map((row, r) => (
                  <div key={r} className="rounded-2xl border border-ink/15 bg-cream border-t-2 border-t-gold p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-ink text-lg leading-snug">{row.stay}</p>
                        {row.detail && <p className="mt-0.5 font-body font-light text-ink/60 text-sm">{row.detail}</p>}
                      </div>
                      {row.tag && <span className="shrink-0 inline-flex px-2 py-0.5 rounded-full bg-gold text-ink font-mono text-[9px] uppercase tracking-wide-editorial">{row.tag}</span>}
                    </div>
                    <p className="mt-3 font-body font-light text-ink/75 text-sm leading-[1.55]">{row.courses}</p>
                    <div className="mt-4 pt-4 border-t border-ink/10 flex items-end justify-between gap-3">
                      <p className="font-mono text-[10px] uppercase tracking-wide-editorial text-ink/55 leading-[1.7]">
                        Stay {row.stayPrice}<br />Golf {row.golf}
                      </p>
                      <div className="text-right">{total(row, true)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </figure>
          );
        }
        if (block.type === "table") {
          const align = (j) => (block.align?.[j] === "right" ? "text-right" : "text-left");
          return (
            <figure key={i} data-testid={`article-table-${i}`} className="my-10 md:my-12 max-w-[680px]">
              <div className="overflow-x-auto border border-ink/15 rounded-sm">
                <table className="w-full border-collapse text-sm">
                  {block.caption && <caption className="sr-only">{block.caption}</caption>}
                  <thead className="bg-ink/5">
                    <tr>
                      {block.columns.map((col, j) => (
                        <th key={j} scope="col" className={`px-4 py-3 font-mono font-normal text-[10px] uppercase tracking-wide-editorial text-ink/60 whitespace-nowrap ${align(j)}`}>
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-t border-ink/10">
                        {row.map((cell, j) => (
                          <td key={j} className={`px-4 py-3 align-top font-body text-ink/85 tabular-nums ${align(j)} ${j === 0 ? "min-w-[9rem]" : ""}`}>
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(block.caption || block.note) && (
                <figcaption className="mt-3 font-body font-light text-ink/60 text-sm leading-[1.6]">
                  {block.caption && <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink/55 not-italic">{block.caption}. </span>}
                  {block.note}
                </figcaption>
              )}
            </figure>
          );
        }
        if (block.type === "callout") {
          return (
            <aside key={i} className="my-10 md:my-12 rounded-2xl border border-ink/15 bg-ink/5 p-6 md:p-7 max-w-[680px]">
              {block.title && (
                <h4 className="mb-4 font-mono text-[10px] uppercase tracking-wide-editorial text-gold">
                  {block.title}
                </h4>
              )}
              <ul className="space-y-3">
                {block.items.map((item, j) => (
                  <li key={j} className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-3">
                    <span className="font-display italic text-ink text-base shrink-0">{item.term}</span>
                    <span className="font-body font-light text-ink/65 text-sm">— {item.def}</span>
                  </li>
                ))}
              </ul>
              {block.note && (
                <p className="mt-5 font-body font-light italic text-ink/60 text-sm leading-[1.6]">{block.note}</p>
              )}
            </aside>
          );
        }
        if (block.type === "pullquote") {
          return (
            <blockquote key={i} className="my-12 md:my-16 border-l-2 border-gold pl-6 md:pl-8 max-w-[640px]">
              <p className="font-display italic font-light text-ink text-2xl md:text-3xl leading-[1.4]">
                {block.text}
              </p>
              {block.cite && (
                <cite className="block mt-4 font-mono not-italic text-[10px] uppercase tracking-[0.16em] text-ink/55">
                  — {block.cite}
                </cite>
              )}
            </blockquote>
          );
        }
        if (block.type === "lead") {
          return (
            <div key={i} data-testid="article-lead" className="my-8 md:my-10 p-6 md:p-7 border-l-2 border-gold bg-ink/5 max-w-[680px]">
              {block.label && (
                <span className="block mb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-gold not-italic">{block.label}</span>
              )}
              <p className="font-display italic font-light text-ink text-lg md:text-xl leading-[1.55]">
                {renderInline(block.text)}
              </p>
            </div>
          );
        }
        if (block.type === "faq") {
          return (
            <div key={i} data-testid={`article-faq-${i}`} className="mt-8 first:mt-0 max-w-[680px]">
              <h3 className="font-display font-normal text-ink text-xl md:text-2xl leading-[1.25] mb-3">
                {block.q}
              </h3>
              <p className="font-body font-light text-ink/80 text-base md:text-lg leading-[1.75]">
                {renderInline(block.a)}
              </p>
            </div>
          );
        }
        if (block.type === "cta") {
          return (
            <div key={i} data-testid="article-cta" className="my-14 md:my-20 p-8 md:p-12 bg-ink text-cream max-w-[760px] rounded-sm">
              {block.eyebrow && (
                <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-gold mb-4">
                  {block.eyebrow}
                </span>
              )}
              {block.heading && (
                <h3 className="font-display font-normal text-cream text-2xl md:text-3xl leading-[1.2] mb-4 max-w-[24ch]">
                  {block.heading}
                </h3>
              )}
              {block.text && (
                <p className="font-body font-light text-cream/80 text-base md:text-lg leading-[1.7] mb-7 max-w-[58ch]">
                  {block.text}
                </p>
              )}
              {block.href && block.label && (
                <Link
                  to={block.href}
                  data-testid="article-cta-link"
                  className="inline-flex items-center gap-3 bg-gold text-ink pl-6 pr-5 py-3 rounded-full font-mono text-[11px] uppercase tracking-[0.18em] hover:bg-cream transition-colors"
                >
                  {block.label}
                  <span>→</span>
                </Link>
              )}
            </div>
          );
        }
        if (block.type === "divider") {
          return (
            <div key={i} className="my-14 md:my-20 text-center text-gold font-mono text-lg tracking-[0.5em]">◆ ◆ ◆</div>
          );
        }
        // paragraph
        const p = (
          <p key={i} className="mt-4 first:mt-0">
            {renderInline(block.text)}
          </p>
        );
        // After the paragraph that follows the 2nd or 4th H2, render the CTA
        // (Simpler: render CTA right after each marked H2 paragraph block.)
        return p;
      })}
    </div>
  );
};

/* ------------------------------- FAQ ------------------------------- */

const FAQ = ({ items }) => {
  const [open, setOpen] = useState(null);
  if (!items || items.length === 0) return null;
  return (
    <section data-testid="article-faq" className="max-w-[760px] mx-auto px-6 md:px-0 mt-14 md:mt-20">
      <h2 className="font-display font-normal text-ink text-2xl md:text-3xl mb-6 tracking-tight">
        Frequently asked
      </h2>
      <ul className="divide-y hairline border-t border-b hairline">
        {items.map((it, i) => {
          const isOpen = open === i;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                data-testid={`faq-item-${i}`}
                className="w-full flex items-center justify-between gap-4 py-4 md:py-5 text-left"
              >
                <span className="font-display text-ink text-lg md:text-xl leading-snug pr-4">
                  {it.q}
                </span>
                <span className={`text-gold text-xl transition-transform duration-300 ${isOpen ? "rotate-45" : ""}`}>+</span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden"
                  >
                    <p className="pb-5 font-body font-light text-ink/75 text-base leading-relaxed">
                      {it.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/* --------------------------- CONTINUE READING --------------------------- */

const ContinueReading = ({ related, hubLabel }) => (
  <section data-testid="continue-reading" className="max-w-[1100px] mx-auto px-6 md:px-12 mt-16 md:mt-24">
    <span className="font-mono text-[10px] uppercase tracking-wide-editorial text-muted">
      — Continue reading
    </span>
    <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
      <Link
        to="/journal"
        data-testid="continue-hub"
        className="group block rounded-2xl border-2 border-ink bg-ink text-cream p-6 hover:border-gold transition-all duration-300"
      >
        <span className="font-mono text-[9px] uppercase tracking-wide-editorial text-gold">Hub</span>
        <h3 className="mt-3 font-display font-light text-cream text-2xl md:text-3xl leading-tight tracking-tight group-hover:text-gold transition-colors">
          {hubLabel}°
        </h3>
        <p className="mt-2 font-body font-light text-cream/65 text-sm">
          All articles in this destination.
        </p>
        <span className="mt-4 inline-block font-mono text-[10px] uppercase tracking-wide-editorial text-cream/70 group-hover:text-gold transition-colors">
          Browse all →
        </span>
      </Link>
      {related.map((a) => (
        <Link
          key={a.slug}
          to={`/journal/${a.slug}`}
          data-testid={`continue-article-${a.slug}`}
          className="group block rounded-2xl border border-ink/15 bg-cream overflow-hidden hover:border-ink/40 transition-all duration-300"
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-ink">
            <img
              src={a.heroImage}
              alt={a.title}
              className="absolute inset-0 w-full h-full object-cover editorial-img transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
            />
          </div>
          <div className="p-5">
            <Badge>{a.articleType}</Badge>
            <h3 className="mt-3 font-display font-light text-ink text-xl leading-tight tracking-tight line-clamp-2 group-hover:text-gold transition-colors">
              {a.title}
            </h3>
            <span className="mt-3 inline-block font-mono text-[9px] uppercase tracking-wide-editorial text-muted">
              {a.readTimeMinutes} min read
            </span>
          </div>
        </Link>
      ))}
    </div>
  </section>
);

/* --------------------------- BOTTOM CTA --------------------------- */

const FooterCTA = ({ destinationLabel }) => (
  <section data-testid="article-footer-cta" className="mt-20 md:mt-32 bg-ink text-cream py-20 md:py-32">
    <div className="max-w-[1100px] mx-auto px-6 md:px-12 text-center">
      <span className="font-mono text-[10px] uppercase tracking-wide-editorial text-gold">
        — Your move
      </span>
      <h2 className="mt-5 font-display font-light text-cream leading-[1] tracking-tight text-4xl md:text-6xl lg:text-7xl max-w-3xl mx-auto">
        Plan your <span className="italic text-gold">{destinationLabel}</span> golf trip.
      </h2>
      <p className="mt-6 font-body font-light text-cream/65 text-base md:text-lg max-w-xl mx-auto">
        Built around the courses you want to play and the tables you don&apos;t yet know.
      </p>
      <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
        <button
          type="button"
          data-testid="footer-cta-tripplanner"
          className="inline-flex items-center gap-2 rounded-full bg-gold text-ink px-7 py-4 font-mono text-[11px] uppercase tracking-wide-editorial hover:bg-cream transition-colors"
        >
          Start planning →
        </button>
        <button
          type="button"
          data-testid="footer-cta-whatsapp"
          className="inline-flex items-center gap-2 rounded-full border border-cream/30 text-cream px-7 py-4 font-mono text-[11px] uppercase tracking-wide-editorial hover:bg-cream hover:text-ink transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.52 3.48A11.78 11.78 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.32-1.66a11.9 11.9 0 0 0 5.74 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.79h-.01a9.89 9.89 0 0 1-5.04-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.85 9.85 0 0 1-1.5-5.24c0-5.45 4.43-9.88 9.9-9.88 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.45 9.87-9.9 9.87Z" />
          </svg>
          WhatsApp us
        </button>
      </div>
    </div>
  </section>
);

/* --------------------- SCROLL-BASED EMAIL CAPTURE SLIDE --------------------- */

const ScrollEmailCapture = ({ slug }) => {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const { submit, submitting, error, honeypotProps } = useHubspotForm(FORM_KEYS.article_newsletter);

  useEffect(() => {
    const key = `gim-email-dismissed-${slug}`;
    try {
      const dismissedAt = Number(sessionStorage.getItem(key) || 0);
      if (dismissedAt && Date.now() - dismissedAt < 1000 * 60 * 60 * 24 * 7) return;
    } catch (err) {
      console.debug("[Article exit-intent] sessionStorage read failed", err);
    }

    // Exit-intent trigger: desktop = mouseleave from top of viewport
    // Mobile = fast upward scroll near top, or visibility change (tab switch)
    const onMouseLeave = (e) => {
      if (e.clientY <= 0) setVisible(true);
    };

    let lastTouchY = 0;
    const onTouchStart = (e) => {
      lastTouchY = e.touches[0].clientY;
    };
    const onTouchMove = (e) => {
      const currentY = e.touches[0].clientY;
      const delta = currentY - lastTouchY;
      // Fast swipe down near the top edge = likely about to leave
      if (window.scrollY < 100 && delta > 40) setVisible(true);
      lastTouchY = currentY;
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") setVisible(true);
    };

    document.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [slug]);

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(`gim-email-dismissed-${slug}`, String(Date.now()));
    } catch (err) {
      console.debug("[Article exit-intent] sessionStorage write failed", err);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (email.trim().length <= 3) return;
    const ok = await submit({ email });
    if (!ok) return;
    setSubmitted(true);
    trackLead({ form: FORM_KEYS.article_newsletter });
    setTimeout(dismiss, 2500);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          data-testid="scroll-email-capture"
          className="fixed bottom-20 right-4 md:right-8 z-40 w-[calc(100%-2rem)] md:w-[400px] bg-cream rounded-2xl border border-ink/15 shadow-2xl p-5 md:p-6"
        >
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            data-testid="scroll-email-dismiss"
            className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-ink/55 hover:text-ink hover:bg-ink/5 transition-colors"
          >
            ×
          </button>
          {!submitted ? (
            <>
              <span className="font-mono text-[10px] uppercase tracking-wide-editorial text-gold">
                Stay in the loop
              </span>
              <h4 className="mt-2 font-display font-light text-ink text-xl md:text-2xl leading-tight tracking-tight">
                Golf in Mexico, <span className="italic">in your inbox</span>.
              </h4>
              <p className="mt-2 font-body font-light text-ink/65 text-sm">
                No spam. Only content worth your time.
              </p>
              <form onSubmit={onSubmit} className="mt-4 flex gap-2">
                <input {...honeypotProps} name="company_website" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="flex-1 bg-cream border-b border-ink/25 focus:border-gold focus:outline-none font-body text-sm py-1.5 text-ink placeholder:text-ink/35"
                />
                <button type="submit" disabled={submitting} className="rounded-full bg-ink text-cream px-4 py-2 font-mono text-[10px] uppercase tracking-wide-editorial hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
                  {submitting ? "…" : "Send →"}
                </button>
              </form>
              {error && (
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wide-editorial text-red-700">
                  {error}
                </p>
              )}
              <ConsentNotice tone="light" testid="consent-notice-article" className="mt-3" />
            </>
          ) : (
            <div className="py-3">
              <p className="font-display italic text-gold text-lg">
                You're on the list.
              </p>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ------------------------------- PAGE ------------------------------- */

/* ───────────────── EXPLORE BY PILLAR — horizontal carousel ─────────────────
   Placeholder: one card per editorial pillar. Each links to the filtered
   Journal view. Once real posts are published, this can be swapped for
   per-pillar latest articles.
   ───────────────────────────────────────────────────────────────────────── */

const RECOMMENDED = [
  {
    title: "Travel Concierge",
    excerpt: "Strategy briefs for booking the right course, season, and stay.",
    image: "/images/0wmultbm-dji-0048.webp",
    href: "/journal?category=the-concierge",
  },
  {
    title: "Founders Journal",
    excerpt: "Notes from Pablo and José — long-form essays on the trips that built GIM.",
    image: "/images/0wyp4brb-cabo-photo.webp",
    href: "/journal?category=founders-journal",
  },
];

const RecommendedReads = () => {
  const scrollerRef = useRef(null);
  const scrollBy = (dir) => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector("[data-rr-card]");
    const distance = card ? card.getBoundingClientRect().width + 24 : 360;
    el.scrollBy({ left: dir * distance, behavior: "smooth" });
  };

  return (
    <section
      data-testid="recommended-reads"
      aria-label="Recommended reads"
      className="bg-cream py-24 md:py-32"
    >
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-12 lg:gap-16 items-start">
        {/* Heading column */}
        <div className="px-6 md:px-12 lg:pl-12 lg:pr-0">
          <h2 className="font-display font-light text-ink text-3xl md:text-4xl lg:text-[2.5rem] leading-[1.1] tracking-tight mb-6">
            Explore by Pillar
          </h2>
          <p className="font-body font-light text-ink/70 text-sm md:text-base leading-[1.65] mb-8 max-w-[28ch]">
            Five editorial pillars guide everything we publish. Pick a thread and follow it.
          </p>
          <Link
            to="/journal"
            data-testid="rr-view-all"
            className="inline-flex items-center gap-2 bg-ink text-cream pl-6 pr-5 py-3 rounded-full font-mono text-[11px] uppercase tracking-[0.18em] hover:bg-gold hover:text-ink transition-colors"
          >
            View All
          </Link>

          {/* Carousel nav arrows — anchored under the heading, always visible */}
          <div className="mt-8 md:mt-10 flex items-center gap-3" data-testid="rr-nav">
            <button
              type="button"
              aria-label="Scroll left"
              data-testid="rr-prev"
              onClick={() => scrollBy(-1)}
              className="w-11 h-11 md:w-12 md:h-12 rounded-full border border-ink/25 text-ink flex items-center justify-center hover:bg-ink hover:text-cream transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Scroll right"
              data-testid="rr-next"
              onClick={() => scrollBy(1)}
              className="w-11 h-11 md:w-12 md:h-12 rounded-full bg-ink text-cream flex items-center justify-center hover:bg-gold hover:text-ink transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>

        {/* Carousel */}
        <div className="relative">
          <div
            ref={scrollerRef}
            data-testid="rr-scroller"
            className="flex gap-6 overflow-x-auto pb-2 pr-6 md:pr-12 pl-6 lg:pl-0 snap-x snap-mandatory scrollbar-hide"
            style={{ scrollbarWidth: "none" }}
          >
            {RECOMMENDED.map((r, i) => (
              <Link
                key={i}
                to={r.href}
                data-rr-card
                data-testid={`rr-card-${i}`}
                className="group flex-none w-[260px] sm:w-[300px] md:w-[340px] snap-start"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-ink mb-5 rounded-sm">
                  <img
                    src={r.image}
                    alt={r.title}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover editorial-img transition-transform duration-[700ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  />
                </div>
                <h3 className="font-display font-light text-ink text-xl md:text-2xl leading-[1.15] tracking-tight mb-3 group-hover:text-gold transition-colors">
                  {r.title}
                </h3>
                <p className="font-body font-light text-ink/65 text-sm md:text-base leading-[1.55] max-w-[30ch]">
                  {r.excerpt}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

/* ─────────────────── LONG READ: progress bar + section index ─────────────────── */
// Only for articles marked longRead: a thin bar for how far the reader is, and a sticky index of the H2 sections on wide screens.
const ReadingProgress = ({ targetRef }) => {
  const [p, setP] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = targetRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      setP(total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [targetRef]);
  return (
    <div aria-hidden className="fixed top-0 inset-x-0 z-[60] h-[3px] bg-transparent pointer-events-none">
      <div className="h-full bg-gold origin-left" style={{ transform: `scaleX(${p})` }} />
    </div>
  );
};

const SectionIndex = ({ sections }) => {
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections.map((s) => s.id).join("|")]);
  return (
    <aside className="hidden xl:block absolute top-0 bottom-0 left-[calc(50%-340px-280px)] w-[220px]">
      <nav aria-label="In this article" className="sticky top-32">
        <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.18em] text-ink/50">In this article</p>
        <ol className="space-y-3 border-l border-ink/15">
          {sections.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className={`block -ml-px pl-4 border-l-2 font-body text-sm leading-snug transition-colors ${active === s.id ? "border-gold text-ink" : "border-transparent text-ink/55 hover:text-ink"}`}
              >
                {s.text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  );
};

/* ───────────────────────────── ARTICLE ───────────────────────────── */
const Article = () => {
  const { slug } = useParams();
  const article = getArticleBySlug(slug);
  const bodyRef = useRef(null);

  // Hash-driven smooth scroll-to-top on slug change
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" in window ? "instant" : "auto" });
  }, [slug]);

  // SEO/JSON-LD — called unconditionally (no-op when article is missing) to keep hook order stable.
  const articleFaqs = (article?.body || [])
    .filter((b) => b.type === "faq")
    .map((b) => ({ q: b.q, a: b.a }));
  useSeo(
    article
      ? {
          title: article.metaTitle || `${article.title}${" | GOLF° IN MEXICO°"}`,
          description: article.metaDescription || article.excerpt || article.subtitle,
          canonical: `/journal/${article.slug}`,
          image: OG_ARTICLES.includes(article.slug) ? `/og/journal-${article.slug}.jpg` : undefined,
          jsonLd: [
            articleSchema({
              headline: article.h1 || article.title,
              description: article.metaDescription || article.excerpt,
              path: `/journal/${article.slug}`,
              image: article.heroImage,
              author: authorByName(article.author?.name),
              datePublished: article.datePublished || "2026-05-01",
            }),
            breadcrumbSchema([
              { name: "Journal", path: "/journal" },
              { name: article.destinationLabel, path: `/journal?destination=${article.destination}` },
              { name: article.title, path: `/journal/${article.slug}` },
            ]),
            ...(articleFaqs.length ? [faqSchema(articleFaqs)] : []),
          ],
        }
      : {},
  );

  if (!article) {
    return <Navigate to="/journal" replace />;
  }

  const related = getRelatedArticles(article.relatedArticles);

  return (
    <main data-testid={`page-article-${article.slug}`} className="reading relative bg-cream pb-0">
      {/* ═════════ HERO — Full-bleed photo + minimal type (matches Destinations) ═════════ */}
      <header
        data-testid="article-hero"
        className="relative text-white overflow-hidden bg-[#0a1510]"
      >
        <img
          src={article.heroImage}
          alt={article.title}
          loading="eager"
          fetchpriority="high"
          className="absolute inset-0 w-full h-full object-cover object-center"
          style={{ filter: "brightness(0.92) saturate(1.02)" }}
        />
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(115deg, rgba(10,21,16,0.88) 0%, rgba(10,21,16,0.72) 35%, rgba(10,21,16,0.32) 65%, rgba(10,21,16,0.18) 100%)",
          }}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-40 pointer-events-none"
          style={{
            background:
              "linear-gradient(to bottom, rgba(10,21,16,0.6) 0%, rgba(10,21,16,0) 100%)",
          }}
        />

        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          data-testid="article-breadcrumb"
          className="relative z-10 pt-32 md:pt-36 max-w-[1200px] mx-auto px-6 md:px-12 pb-6"
        >
          <ol className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/70">
            <li><Link to="/" className="hover:text-[var(--c-gold)] transition-colors">Home</Link></li>
            <li aria-hidden>›</li>
            <li><Link to="/journal" className="hover:text-[var(--c-gold)] transition-colors">Journal</Link></li>
            <li aria-hidden>›</li>
            <li className="text-[var(--c-gold)] truncate max-w-[260px] md:max-w-none">{article.categoryLabel || article.destinationLabel}</li>
          </ol>
        </nav>

        <div className="relative z-10 max-w-[1200px] mx-auto px-6 md:px-12 pt-8 md:pt-12 pb-20 md:pb-28 min-h-[60vh] md:min-h-[68vh] flex flex-col justify-end">
          <motion.h1
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-light text-white tracking-tight text-3xl md:text-5xl lg:text-[3.75rem] leading-[1.08] max-w-[22ch]"
            style={{ textShadow: "0 2px 24px rgba(10,21,16,0.45)" }}
          >
            {article.h1}
          </motion.h1>
          {article.subtitle && (
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 md:mt-8 font-body font-light text-white/85 text-base md:text-xl leading-[1.6] max-w-[640px]"
              style={{ textShadow: "0 1px 12px rgba(10,21,16,0.5)" }}
            >
              {article.subtitle}
            </motion.p>
          )}
          <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--c-gold)]">
            {article.readTimeMinutes} min read · {article.pricesChecked ? `Prices checked ${article.pricesChecked}` : `Updated ${article.updated}`}
          </p>

          {article.author && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
              data-testid="article-byline"
              className="mt-6 flex items-center gap-4"
            >
              <img
                src={article.author.photo}
                alt={article.author.name}
                loading="lazy"
                data-testid="article-byline-photo"
                className="w-12 h-12 md:w-14 md:h-14 rounded-full object-cover border border-white/30 shadow-[0_4px_20px_rgba(0,0,0,0.4)]"
              />
              <div className="leading-tight">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/55 mb-1">
                  Words by
                </p>
                <p
                  className="font-display text-white text-base md:text-lg"
                  data-testid="article-byline-name"
                >
                  {article.author.name}
                </p>
                {article.author.role && (
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--c-gold)] mt-0.5">
                    {article.author.role}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </header>

      {/* Body */}
      <section ref={bodyRef} data-testid="article-body" className="relative bg-cream py-12 md:py-16">
        {article.longRead && (
          <>
            <ReadingProgress targetRef={bodyRef} />
            <SectionIndex sections={article.body.filter((b) => b.type === "h2" && b.id)} />
          </>
        )}
        <Body blocks={article.body} destinationLabel={article.destinationLabel} />
      </section>

      {/* Related articles + destination hub */}
      {related.length > 0 && (
        <ContinueReading related={related} hubLabel={article.destinationLabel} />
      )}

      {/* Recommended Reads — horizontal scroll carousel */}
      <RecommendedReads />

      {/* Scroll-triggered email capture */}
      <ScrollEmailCapture slug={article.slug} />
    </main>
  );
};

export default Article;
