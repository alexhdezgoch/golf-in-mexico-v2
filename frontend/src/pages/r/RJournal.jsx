import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { useSeo, breadcrumbSchema, articleSchema, faqSchema, SITE_URL } from "@/hooks/useSeo";
import { ARTICLES, TYPES, getArticleBySlug, getRelatedArticles } from "@/data/articles";
import { SectionIntro, CardRail, Card, SoftenedCall, Concierge, Sources, useRailWheel } from "@/components/reverie/R";
import { GUIDE_AUTHORS } from "@/data/authors";

/* Journal (2026-11-03): the index is set like The Golfer's Journal category pages (centred title, a topic filter, a
   three-column grid of square pictures with the topic over a hairline), the article like Reverie's planning guides
   (title, subtitle and author on the green band, the picture full width, the text beside a sticky jump list of its
   sections). Every word is the article dataset's own (src/data/articles.js). */

const slug = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const typeLabel = (a) => (TYPES.find((t) => t.slug === a.articleType || t.slug === `${a.articleType}s`) || {}).label || a.articleType;

const col = "max-w-[720px]";

/* Reading mode (2026-12-02, articles marked "reading"): the brand's colours and typeface, set for reading first:
   one column of about 65 characters, 17-18px regular text with 1.6 leading, darker ink, headings in sentence case,
   whitespace instead of rules, and a sticky "Jump to" bar instead of the side list. */
/* Running text in both modes, set like the bachelor-trip story Pablo prefers (2026-12-03): Inter Light 16px,
   leading 1.8, in the site ink. Quotes on phones stay larger and green, so the two still read apart. */
const BODY = "r-body text-[16px] leading-[1.8] font-light text-[var(--r-ink)]";
const RD_BODY = BODY;
const RD_H2 = "scroll-mt-36 r-title normal-case tracking-[-0.01em] text-[26px] md:text-[32px] leading-[1.15] text-[var(--r-green)]";

/* "[VERIFICAR …]", "[PROPUESTA …]" and "[NOTA …]" notes in a draft show highlighted, so whoever reviews it sees what still needs confirming; a published article has none. */
const NOTE = /(\[(?:VERIFICAR|PROPUESTA|NOTA)[^\]]*\])/g;
const inline = (text) =>
  typeof text === "string" && /\[(VERIFICAR|PROPUESTA|NOTA)/.test(text)
    ? text.split(NOTE).map((part, i) =>
        /^\[(VERIFICAR|PROPUESTA|NOTA)/.test(part) ? (
          <mark key={i} className="bg-[#fff1a8] text-[var(--r-ink)] px-1 text-[0.8em] font-semibold">{part}</mark>
        ) : (
          <span key={i}>{links(part)}</span>
        ),
      )
    : links(text);

/* "[label](/path)" in the article text becomes a link (2026-11-23: the redesign printed the brackets as they were). */
const links = (text) =>
  typeof text === "string" && text.includes("](")
    ? text.split(/(\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
        const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (!m) return part;
        const ext = /^https?:/.test(m[2]);
        return <a key={i} href={m[2]} {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="underline underline-offset-4 decoration-1 hover:opacity-70">{m[1]}</a>;
      })
    : text;

/* A winner's pictures (hotel first, then its courses): swipe or use the arrows; every picture stays in the HTML. */
const Gallery = ({ items, aspect = "aspect-[4/3] md:aspect-[4/5]" }) => {
  const ref = useRef(null);
  const [i, setI] = useState(0);
  useRailWheel(ref); // one axis per wheel gesture (2026-12-09)
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const on = () => setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, []);
  const go = (n) => ref.current?.scrollTo({ left: n * ref.current.clientWidth, behavior: "smooth" });
  const arrow = "absolute top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[rgba(251,249,243,0.9)] text-[var(--r-green)] flex items-center justify-center text-[18px] disabled:opacity-0 transition-opacity";
  return (
    <div>
      <div className="relative">
        <div ref={ref} className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide">
          {items.map((x) => (
            <img key={x.src} src={x.src} alt={x.alt || ""} loading="lazy" className={`snap-start shrink-0 w-full ${aspect} object-cover bg-[var(--r-cream-2)]`} style={x.position ? { objectPosition: x.position } : undefined} />
          ))}
        </div>
        {items.length > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => go(i - 1)} disabled={i === 0} className={`${arrow} left-3`}>‹</button>
            <button type="button" aria-label="Next photo" onClick={() => go(i + 1)} disabled={i === items.length - 1} className={`${arrow} right-3`}>›</button>
          </>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-4">
        <span className="text-[13px] text-[var(--r-ink-soft)]">{inline(items[i]?.caption)}</span>
        {items.length > 1 && (
          <span className="flex gap-1.5 shrink-0" aria-hidden="true">
            {items.map((x, k) => <span key={x.src} className={`w-1.5 h-1.5 rounded-full ${k === i ? "bg-[var(--r-green)]" : "bg-[rgba(30,57,43,0.25)]"}`} />)}
          </span>
        )}
      </div>
    </div>
  );
};

const Block = ({ b, air, rd, people, prev, next, facts }) => {
  if (rd) {
    const r = readingBlock({ b, people, prev, next, facts });
    if (r !== undefined) return r;
  }
  switch (b.type) {
    case "lead":
      // With a label, the lead is the article's short answer, set apart in a box at the top.
      return b.label ? (
        <div className={`${col} bg-white border-l-4 border-[var(--r-green)] px-6 md:px-8 py-7 mb-10`}>
          <span className="r-eyebrow text-[var(--r-ink-soft)] block mb-3">{b.label}</span>
          <p className="r-body text-[18px] md:text-[20px] leading-[1.6] text-[var(--r-green)]">{inline(b.text)}</p>
        </div>
      ) : (
        <p className={`${col} r-body text-[20px] md:text-[21px] leading-[1.6] text-[var(--r-green)] mb-10`}>{inline(b.text)}</p>
      );
    case "p":
      return <p className={`${air ? "max-w-[64ch]" : col} ${BODY} ${air ? "mb-7" : "mb-6"}`}>{inline(b.text)}</p>;
    case "h2":
      return <h2 id={slug(b.text)} className={`${col} scroll-mt-28 r-title text-[24px] md:text-[26px] text-[var(--r-green)] ${air ? "mt-16 md:mt-[140px] mb-6 md:mb-8" : "mt-16 mb-6"}`}>{b.text}</h2>;
    case "h3":
      return <h3 className={`${col} r-title text-[17px] text-[var(--r-green)] ${air ? "mt-14 mb-5" : "mt-10 mb-4"}`}>{b.text}</h3>;
    case "divider":
      return <hr className="max-w-[120px] mx-auto my-16 border-[rgba(30,57,43,0.25)]" />;
    case "image":
      return (
        <figure className={air ? "my-20 md:my-28" : "my-12"}>
          {b.src ? (
            <img src={b.src} alt={b.alt || ""} loading="lazy" className="w-full object-cover" />
          ) : (
            // A picture still to come: a grey box with the draft's note, so the layout reads as it will.
            <div className="w-full aspect-[16/9] bg-[var(--r-cream-2)] flex items-center justify-center p-6 text-center">{inline(b.placeholder)}</div>
          )}
          {b.caption && <figcaption className="mt-3 text-[12px] text-[var(--r-ink-soft)] text-center">{inline(b.caption)}</figcaption>}
        </figure>
      );
    case "list":
      // ordered: steps, numbered in the body text style (who-can-plan, 2026-12-03).
      if (b.ordered) return (
        <ol className={`${col} flex flex-col gap-4 mb-8`}>
          {b.items.map((x, i) => (
            <li key={i} className={`${BODY} grid grid-cols-[28px_1fr]`}>
              <span aria-hidden="true" className="font-semibold text-[var(--r-green)] tabular-nums">{i + 1}.</span>
              <span>{x.title && <strong className="font-semibold text-[var(--r-green)]">{x.title}: </strong>}{inline(x.text)}</span>
            </li>
          ))}
        </ol>
      );
      return (
        <ul className={`${col} flex flex-col gap-4 mb-8`}>
          {b.items.map((x, i) => (
            <li key={i} className="r-body text-[16px] border-l-2 border-[var(--r-green)] pl-4">
              {x.title && <strong className="font-semibold text-[var(--r-green)]">{x.title}: </strong>}{inline(x.text)}
            </li>
          ))}
        </ul>
      );
    case "columns":
      return (
        <div className="my-12 grid gap-8 md:grid-cols-2">
          {b.columns.map((c) => (
            <div key={c.heading} className="bg-white border-[10px] border-[#e8e4d6] p-6">
              <h4 className="r-title text-[14px] text-[var(--r-green)] mb-4">{c.heading}</h4>
              <ul className="flex flex-col divide-y divide-[#ddd8c8]">
                {c.items.map((x) => (
                  <li key={x.title} className="py-2.5 flex justify-between gap-4 text-[14px]">
                    <span className="font-semibold text-[var(--r-green)]">{x.title}</span><span className="text-[var(--r-ink-soft)] text-right">{x.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      );
    case "priceCards":
      return (
        <div className="my-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {b.items.map((x) => (
            <div key={x.title} className="bg-white border-[10px] border-[#e8e4d6] p-6 flex flex-col gap-2">
              <span className="r-eyebrow text-[var(--r-ink-soft)]">{x.tag}</span>
              <span className="r-title text-[17px] text-[var(--r-green)]">{x.title}</span>
              <span className="text-[22px] font-extrabold tabular-nums text-[var(--r-green)]">{x.price}</span>
              <span className="text-[12px] text-[var(--r-ink-soft)]">{x.unit}</span>
              <p className="r-body text-[14px] mt-2">{x.note}</p>
            </div>
          ))}
        </div>
      );
    case "statement":
      // The short answer as an open statement (no box): large, centred, with air around it.
      return (
        <div className="max-w-[680px] mx-auto text-center mt-6 md:mt-10 mb-16 md:mb-[140px]">
          <span className="r-eyebrow text-[var(--r-ink-soft)] block mb-6">{b.label}</span>
          <p className="r-body text-[20px] md:text-[24px] leading-[1.55] text-[var(--r-green)]">{inline(b.text)}</p>
          {b.more && <p className={`${BODY} text-left max-w-[60ch] mx-auto mt-8`}>{inline([b.brand, b.more].filter(Boolean).join(" "))}</p>}
        </div>
      );
    case "picks":
      // The winners as the site's card slider (the same rail as Curated Trips); each card jumps to its section.
      return (
        <div className={`${col} -mx-5 md:-mx-[80px] my-10`}>
          <CardRail label={b.label}>
            {b.items.map((x) => (
              <Card key={x.title} href={`#${slug(x.section)}`} image={x.image} eyebrow={`${x.n} · ${x.category}`} title={x.title} text={x.courses} cta={`From ${x.from} per person`} credit={x.credit} />
            ))}
          </CardRail>
        </div>
      );
    case "winner": {
      // A winner as a picture beside its essentials (number, category, name, price, the first paragraph), alternating sides.
      const pic = (
        <figure className="order-first lg:order-none lg:w-[40%] lg:shrink-0">
          {b.gallery ? (
            <Gallery items={b.gallery} />
          ) : (
            <>
              <img src={b.image} alt={b.alt || ""} loading="lazy" className="w-full aspect-[4/3] md:aspect-[4/5] object-cover bg-[var(--r-cream-2)]" />
              {b.caption && <figcaption className="mt-2 text-[13px] text-[var(--r-ink-soft)]">{inline(b.caption)}</figcaption>}
            </>
          )}
        </figure>
      );
      const text = (
        <div className="flex flex-col gap-4 md:gap-5">
          {!b.noEyebrow && <span className="r-eyebrow text-[var(--r-ink-soft)]">{b.n} · {b.category}</span>}
          <h2 id={slug(b.h2)} className="scroll-mt-28 r-title text-[24px] md:text-[28px] lg:text-[26px] leading-[1.15] text-[var(--r-green)]">{b.h2}</h2>
          <span className="text-[13px] md:text-[14px] text-[var(--r-ink-soft)]">
            from <span className="text-[24px] md:text-[22px] font-extrabold tabular-nums text-[var(--r-green)]">{b.from}</span> per person
          </span>
          {b.text && <p className="r-body text-[16px] leading-[1.65] md:leading-[1.8] font-normal md:font-light">{inline(b.text)}</p>}
        </div>
      );
      return (
        <section className="mt-16 md:mt-[150px] mb-8 md:mb-14 md:pt-20 md:border-t border-[rgba(30,57,43,0.2)] flex flex-col gap-6 md:gap-10 lg:flex-row lg:items-center lg:gap-12">
          {b.flip ? <>{text}{pic}</> : <>{pic}{text}</>}
        </section>
      );
    }
    case "worth":
      // Other hotels we'd consider: name and courses, two lines at most each.
      return (
        <div className={`${col} ${prev?.type === "packages" && prev.collapsed ? "hidden peer-open:block md:block mt-6 mb-10" : "my-10"} md:my-16`}>
          <span className="r-eyebrow text-[var(--r-ink-soft)] block mb-2">{b.label}</span>
          <ul className="border-t border-[rgba(30,57,43,0.2)]">
            {b.items.map((x) => (
              <li key={x.title} className="border-b border-[rgba(30,57,43,0.2)] py-5">
                <span className="block r-title text-[16px] md:text-[15px] text-[var(--r-green)] mb-1.5">{x.title}</span>
                <span className={`block ${BODY} max-w-[64ch]`}>{inline(x.text)}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "next":
      return (
        <p className={`${col} mt-14 md:mt-16`}>
          <a href={`#${slug(b.label)}`} className="r-link text-[var(--r-green)] text-[14px]">Next: {b.label} →</a>
        </p>
      );
    case "table":
      return (
        // srOnly: kept for search engines and screen readers when a slider shows the same picks.
        <figure className={b.srOnly ? "sr-only" : `${col} my-10`}>
          {b.caption && <figcaption className="r-eyebrow text-[var(--r-ink-soft)] mb-3">{b.caption}</figcaption>}
          <div className={`${b.columns.length > 2 ? "hidden md:block" : ""} overflow-x-auto bg-white border border-[#ddd8c8]`}>
            <table className="w-full border-collapse text-[15px]">
              <thead>
                <tr className="bg-[var(--r-cream-2)]">
                  {b.columns.map((c, j) => (
                    <th key={c} scope="col" className={`px-5 py-3 r-eyebrow font-normal text-[var(--r-ink-soft)] ${b.align?.[j] === "right" ? "text-right" : "text-left"}`}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r} className="border-t border-[#e8e4d6]">
                    {row.map((cell, j) => (
                      <td key={j} className={`px-5 py-3 tabular-nums ${j === 0 ? "font-semibold text-[var(--r-green)]" : ""} ${b.align?.[j] === "right" ? "text-right whitespace-nowrap" : ""}`}>{inline(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.columns.length > 2 && (
            // Three or more columns don't fit a phone: one card per row, the first cell as its title (as the package tables do).
            <ul className="md:hidden flex flex-col divide-y divide-[#e8e4d6] bg-white border border-[#ddd8c8]">
              {b.rows.map((row, r) => (
                <li key={r} className="px-4 py-4">
                  <span className="block font-semibold text-[15px] text-[var(--r-green)]">{inline(row[0])}</span>
                  <dl className="mt-2 flex flex-col gap-1 text-[14px]">
                    {row.slice(1).map((cell, j) => (
                      <div key={j} className="flex justify-between gap-4">
                        <dt className="text-[var(--r-ink-soft)]">{b.columns[j + 1]}</dt>
                        <dd className="text-right tabular-nums">{inline(cell)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
          {b.note && <p className="mt-3 text-[12px] text-[var(--r-ink-soft)]">{b.note}</p>}
        </figure>
      );
    case "packages": {
      // Stay and play packages side by side: a table from md up, a card per package on phones. The total per person is what readers scan for.
      const total = (x, big) =>
        x.total ? (
          <span className={`font-extrabold tabular-nums text-[var(--r-green)] ${big ? "text-[24px] leading-none" : "text-[18px]"}`}>
            <span className="r-eyebrow font-normal text-[var(--r-ink-soft)] mr-1.5 align-middle">from</span>{x.total}
          </span>
        ) : (
          <a href="/trip-builder" className="r-link text-[var(--r-green)] text-[14px] font-semibold">Ask us</a>
        );
      const Wrap = b.collapsed ? "details" : "figure";
      return (
        // collapsed: the price breakdown folds under "See the prices" (still in the page's HTML for search engines).
        <Wrap className={b.bare ? "" : `${col} ${b.collapsed ? `my-8 md:my-16 group ${next?.type === "worth" ? "peer" : ""} border-y border-[rgba(30,57,43,0.2)] py-5` : "my-10"}`}>
          {b.collapsed ? (
            <summary className="r-hit cursor-pointer list-none flex justify-between items-center gap-4">
              <span className={rd ? "text-[15px] font-semibold text-[var(--r-green)]" : "r-eyebrow text-[var(--r-green)]"}>{next?.type === "worth" && <span className="md:hidden">Prices and alternatives</span>}<span className={next?.type === "worth" ? "hidden md:inline" : ""}>{rd ? "See the price breakdown" : `See the prices · ${b.caption}`}</span></span>
              <span aria-hidden="true" className="text-[var(--r-green)] group-open:rotate-45 transition-transform">+</span>
            </summary>
          ) : (
            b.caption && <figcaption className="r-eyebrow text-[var(--r-ink-soft)] mb-3">{b.caption}</figcaption>
          )}
          <div className={`hidden md:block bg-white border border-[#ddd8c8] ${b.collapsed ? "mt-4" : ""}`}>
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="bg-[var(--r-cream-2)]">
                  {["Where you stay", "Courses", "Stay", "Golf", "Total per person"].map((c, j) => (
                    <th key={c} scope="col" className={`px-4 py-3 r-eyebrow font-normal text-[var(--r-ink-soft)] whitespace-nowrap ${j >= 2 ? "text-right" : "text-left"}`}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((x) => (
                  <tr key={x.stay} className="border-t border-[#e8e4d6] align-top">
                    <td className="px-4 py-4 min-w-[170px]">
                      <span className="block font-semibold text-[15px] text-[var(--r-green)] leading-snug">{x.stay}</span>
                      {x.detail && <span className="block text-[12px] text-[var(--r-ink-soft)] mt-0.5">{x.detail}</span>}
                      {x.tag && <span className="inline-block mt-2 bg-[var(--r-green)] text-[var(--r-cream)] r-eyebrow px-2 py-0.5">{x.tag}</span>}
                    </td>
                    <td className="px-4 py-4 r-body text-[14px] leading-[1.55]">{x.courses}</td>
                    <td className="px-4 py-4 text-right tabular-nums">{x.stayPrice}</td>
                    <td className="px-4 py-4 text-right tabular-nums">{x.golf}</td>
                    <td className="px-4 py-4 text-right whitespace-nowrap bg-[var(--r-cream-2)]">{total(x)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={`md:hidden flex flex-col gap-4 ${b.collapsed ? "mt-4" : ""}`}>
            {b.rows.map((x) => (
              <div key={x.stay} className="bg-white border-[10px] border-[#e8e4d6] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="block r-title text-[16px] text-[var(--r-green)] leading-snug">{x.stay}</span>
                    {x.detail && <span className="block text-[13px] text-[var(--r-ink-soft)] mt-0.5">{x.detail}</span>}
                  </div>
                  {x.tag && <span className="shrink-0 bg-[var(--r-green)] text-[var(--r-cream)] r-eyebrow px-2 py-0.5">{x.tag}</span>}
                </div>
                <p className="r-body text-[13px] font-normal mt-3">{x.courses}</p>
                <div className="mt-4 pt-4 border-t border-[#e8e4d6] flex items-end justify-between gap-3">
                  <span className="text-[12px] text-[var(--r-ink-soft)] leading-[1.7]">Stay {x.stayPrice}<br />Golf {x.golf}</span>
                  <span className="text-right">{total(x, true)}</span>
                </div>
              </div>
            ))}
          </div>
          {b.note && <p className={`${BODY} mt-6 max-w-[64ch]`}>{inline(b.note)}</p>}
        </Wrap>
      );
    }
    case "voices":
      // "The agent" and "The player" in their own words, set like the destination guides' voices (GuideVoices.jsx).
      return (
        <div className={`${col} my-10 md:my-20 grid gap-7 md:gap-12 border-t md:border-t-0 border-[rgba(30,57,43,0.2)] pt-7 md:pt-0 ${b.items.length > 1 ? "md:grid-cols-2" : ""}`}>
          {b.items.map((v, i) => (
            <figure key={i} className="flex flex-col gap-3 md:gap-4 md:border-t border-[rgba(30,57,43,0.2)] md:pt-6">
              <figcaption className="flex items-center gap-3 text-[var(--r-ink-soft)]">
                {(() => { const p = people?.find((x) => x.name === (v.who === "player" ? "José Islas" : "Pablo De La Mora"))?.photo; return p ? <img src={p} alt="" className="w-8 h-8 md:w-9 md:h-9 rounded-full object-cover shrink-0" /> : null; })()}
                <span className="md:hidden text-[13px]"><span className="font-medium text-[var(--r-green)]">{v.who === "player" ? "José" : "Pablo"}</span> · {v.who === "player" ? "The player" : "The agent"}</span>
                <span className="hidden md:inline r-eyebrow">{v.who === "player" ? "The player · José Islas" : "The agent · Pablo De La Mora"}</span>
              </figcaption>
              <blockquote className="r-title normal-case text-[17px] md:text-[18px] leading-[1.45] font-semibold md:font-extrabold text-[var(--r-green)]">“{inline(v.text)}”</blockquote>
            </figure>
          ))}
        </div>
      );
    case "callout":
      return (
        <aside className={`${col} my-12`}>
          <div className="bg-[var(--r-green)] text-[var(--r-cream)] p-8">
            <h4 className="r-title text-[15px] mb-5">{b.title}</h4>
            <dl className="flex flex-col gap-3">
              {b.items.map((x) => (
                <div key={x.term}><dt className="font-semibold text-[15px]">{x.term}</dt><dd className="r-body text-[14px] opacity-85">{x.def}</dd></div>
              ))}
            </dl>
            {b.note && <p className="r-body text-[13px] opacity-80 mt-5">{b.note}</p>}
          </div>
        </aside>
      );
    case "faq":
      return (
        <details className={`${col} group mb-0`}>
          <summary className="r-hit cursor-pointer list-none flex justify-between gap-6 border-b border-[rgba(30,57,43,0.2)] py-5 r-title text-[16px] md:text-[14px] leading-[1.3] md:leading-[1.08] text-[var(--r-green)]">
            {b.q}<span aria-hidden="true" className="transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className={`${BODY} py-4 max-w-[64ch]`}>{inline(b.a)}</p>
        </details>
      );
    case "cta":
      return (
        <section className="bg-[var(--r-green)] text-[var(--r-cream)] px-6 py-[70px] my-16">
          <div className="max-w-[620px] mx-auto flex flex-col items-center text-center gap-5">
            {b.eyebrow && <span className="r-eyebrow opacity-80">{b.eyebrow}</span>}
            <h3 className="r-title text-[24px] md:text-[28px]">{b.heading}</h3>
            {b.text && <p className="r-body text-[15px] opacity-90">{b.text}</p>}
            <a href={b.href} className="r-btn r-btn-light mt-2">{b.label}</a>
          </div>
        </section>
      );
    default:
      return null;
  }
};


const Voice = ({ v, people, rd }) => {
  const photo = people?.find((x) => x.name === (v.who === "player" ? "José Islas" : "Pablo De La Mora"))?.photo;
  if (rd) {
    // Phones and tablets (Pablo, 2026-12-03): a quote must read as a quote, not another paragraph. Light, larger,
    // green, set off by a green rule (the /about quote style); the name below in the site's eyebrow style.
    return (
      <figure>
        <blockquote className="font-light text-[20px] leading-[1.45] text-[var(--r-green)] border-l-2 border-[var(--r-green)] pl-4">“{inline(v.text)}”</blockquote>
        <figcaption className="mt-3 pl-4 flex items-center gap-2.5 r-eyebrow text-[#6b6552]">
          {photo && <img src={photo} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />}
          <span>{v.who === "player" ? "José Islas" : "Pablo De La Mora"} · {v.who === "player" ? "The player" : "The agent"}</span>
        </figcaption>
      </figure>
    );
  }
  return (
    <figure>
      {/* Every quote set the same way, regular weight (Pablo, 2026-12-03). */}
      <blockquote className="text-[17px] md:text-[18px] leading-[1.6] text-[var(--r-green)]">“{inline(v.text)}”</blockquote>
      <figcaption className="mt-3 flex items-center gap-2.5 text-[14px] text-[var(--r-ink-soft)]">
        {photo && <img src={photo} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />}
        <span><span className="font-medium text-[var(--r-green)]">{v.who === "player" ? "José Islas" : "Pablo De La Mora"}</span>, {v.who === "player" ? "the player" : "the agent"}</span>
      </figcaption>
    </figure>
  );
};

const readingBlock = ({ b, people, prev, next, facts }) => {
  switch (b.type) {
    case "p":
      return <p className={`${col} ${RD_BODY} mb-5`}>{inline(b.text)}</p>;
    case "h2":
      return <h2 id={slug(b.text)} className={`${col} ${RD_H2} mt-[72px] mb-4`}>{b.text}</h2>;
    case "winner":
      // Headline, the pictures, the facts at a glance (from the comparison table), then the reasoning.
      return (
        <section className="mt-16 md:mt-24 mb-8 flex flex-col gap-5 md:gap-6">
          <h2 id={slug(b.h2)} className={RD_H2}>{b.h2}</h2>
          <figure>
            {b.gallery ? <Gallery items={b.gallery} aspect="aspect-[4/3]" /> : <img src={b.image} alt={b.alt || ""} loading="lazy" className="w-full aspect-[4/3] object-cover bg-[var(--r-cream-2)]" />}
          </figure>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 bg-[var(--r-cream-2)] px-5 py-4 text-[15px] md:text-[16px] leading-[1.45]">
            {facts && [["Best for", facts[0]], ["Where you stay", facts[1]], ["Where you play", facts[2]]].map(([k, v]) => (
              <Fragment key={k}><dt className="text-[var(--r-ink-soft)]">{k}</dt><dd className="text-[var(--r-green)] font-medium">{inline(v)}</dd></Fragment>
            ))}
            <dt className="text-[var(--r-ink-soft)] self-baseline">From</dt>
            <dd className="text-[var(--r-green)] self-baseline"><span className="text-[22px] font-extrabold tabular-nums">{b.from}</span> per person</dd>
          </dl>
          {b.text && <p className={RD_BODY}>{inline(b.text)}</p>}
        </section>
      );
    case "voices":
      return (
        <div className={`${col} my-10 md:my-12 flex flex-col gap-7`}>
          {b.items.map((v, i) => <Voice key={i} v={v} people={people} rd />)}
        </div>
      );
    case "worth":
      return (
        <div className={`${col} ${prev?.type === "packages" && prev.collapsed ? "hidden peer-open:block md:block mt-6 mb-10" : "my-10"} md:my-12`}>
          <span className="block text-[15px] font-semibold text-[var(--r-green)] mb-3">{b.label}</span>
          <ul className="flex flex-col gap-5">
            {b.items.map((x) => (
              <li key={x.title}>
                <span className="block text-[17px] font-semibold text-[var(--r-green)] mb-1">{x.title}</span>
                <span className={`block ${RD_BODY}`}>{inline(x.text)}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "faq":
      return (
        <details className={`${col} group`}>
          <summary className="r-hit cursor-pointer list-none flex justify-between gap-6 border-b border-[rgba(30,57,43,0.15)] py-4 text-[17px] leading-[1.35] font-semibold text-[var(--r-green)]">
            {b.q}<span aria-hidden="true" className="transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className={`${RD_BODY} py-4`}>{inline(b.a)}</p>
        </details>
      );
    case "statement":
      return (
        <div className="max-w-[680px] mx-auto text-center mt-6 md:mt-10 mb-16 md:mb-24">
          <span className="r-eyebrow text-[var(--r-ink-soft)] block mb-6">{b.label}</span>
          <p className="r-body text-[21px] md:text-[24px] leading-[1.5] font-normal text-[var(--r-green)]">{inline(b.text)}</p>
          {b.more && <p className={`${RD_BODY} text-left mt-8`}>{inline([b.brand, b.more].filter(Boolean).join(" "))}</p>}
        </div>
      );
    default:
      return undefined;
  }
};

/* Reading mode is for phones and tablets; from 1024px the article keeps its standard layout (Pablo, 2026-12-02). */
const WIDE = "(min-width: 1024px)";
const useWide = () => {
  const [w, setW] = useState(() => typeof window !== "undefined" && window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const on = () => setW(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return w;
};

/* A winner's pictures (Discovery Land's experiences, quieter in v8): one large picture and small thumbnails to switch it.
   The caption shows under the picture with its photo credit ("Photo: Nobu Hotel Los Cabos"), small and grey (Pablo, 2026-12-03). */
const Thumbs = ({ items, aspect }) => {
  const [i, setI] = useState(0);
  const cur = items[i] || items[0];
  return (
    <figure>
      <img src={cur.src} alt={cur.alt || ""} loading="lazy" className={`w-full ${aspect} object-cover bg-[var(--r-cream-2)]`} style={cur.position ? { objectPosition: cur.position } : undefined} />
      {cur.caption && <figcaption className="mt-2 text-[12px] md:text-[13px] text-[var(--r-ink-soft)]">{inline(cur.caption)}</figcaption>}
      {items.length > 1 && (
        <div className="mt-3 flex gap-2">
          {items.map((x, k) => (
            <button key={x.src} type="button" onClick={() => setI(k)} aria-label={`Show photo ${k + 1}${x.alt ? `: ${x.alt}` : ""}`} aria-pressed={k === i} className={`r-hit block border-b-2 pb-1 transition-colors ${k === i ? "border-[var(--r-green)]" : "border-transparent"}`}>
              <img src={x.src} alt="" loading="lazy" className={`w-12 h-12 md:w-14 md:h-14 object-cover transition-opacity ${k === i ? "opacity-100" : "opacity-45 hover:opacity-80"}`} style={x.position ? { objectPosition: x.position } : undefined} />
            </button>
          ))}
        </div>
      )}
    </figure>
  );
};

/* One row of a winner's folds: a hairline, one open at a time. */
const Fold = ({ name, title, open, children }) => (
  <details name={name} open={open} className="group border-b border-[rgba(30,57,43,0.15)]">
    <summary className="r-hit cursor-pointer list-none flex items-center gap-3 py-4 text-[15px] md:text-[16px] font-medium text-[var(--r-green)]">
      <span className="flex-1">{title}</span>
      <span aria-hidden="true" className="text-[18px] leading-none group-open:rotate-45 transition-transform">+</span>
    </summary>
    <div className="pb-7 pt-1">{children}</div>
  </details>
);

const Facts = ({ facts, from }) => (
  <dl className="flex flex-col gap-4 text-[15px] leading-[1.45]">
    {facts && [["Best for", facts[0]], ["Where you stay", facts[1]], ["Where you play", facts[2]]].map(([k, v]) => (
      <div key={k}><dt className="r-eyebrow text-[var(--r-ink-soft)] mb-1">{k}</dt><dd className="text-[var(--r-green)] font-medium">{inline(v)}</dd></div>
    ))}
    {from && <div><dt className="r-eyebrow text-[var(--r-ink-soft)] mb-1">From</dt><dd className="text-[var(--r-green)]"><span className="text-[22px] font-extrabold tabular-nums">{from}</span> per person</dd></div>}
  </dl>
);

const who = (v) => (v.who === "player" ? { name: "José Islas", first: "José", role: "the player" } : { name: "Pablo De La Mora", first: "Pablo", role: "the agent" });

/* A winner and what follows it (v8, Pablo 2026-12-03: design for reading, every word kept):
   "Pick n of 4", the title, the price large, one large picture, the reasoning beside its facts,
   then the rest folded: Pablo's take, José's take, the price breakdown and "Worth mentioning". Same order on phone and desktop. */
const WinnerGroup = ({ b, rest, rd, people, facts, n, total }) => {
  const voices = rest.find((x) => x.type === "voices");
  const pkg = rest.find((x) => x.type === "packages");
  const notes = rest.filter((x) => x.type === "p");
  const worth = rest.find((x) => x.type === "worth");
  const pics = b.gallery || [{ src: b.image, alt: b.alt, caption: b.caption }];
  const id = slug(b.h2);
  const vs = voices?.items || [];
  return (
    <section className={rd ? "mt-[72px] mb-5" : "mt-20 md:mt-[140px] mb-8 md:mb-14"}>
      <span className="r-eyebrow text-[var(--r-ink-soft)] block mb-4 tabular-nums">Pick {n} of {total}</span>
      <h2 id={id} className={rd ? RD_H2 : "scroll-mt-28 r-title text-[26px] md:text-[32px] leading-[1.1] text-[var(--r-green)]"}>{b.h2}</h2>
      <p className={`${rd ? "mt-2" : "mt-4"} text-[15px] text-[var(--r-ink-soft)]`}>from <span className="text-[34px] md:text-[44px] leading-none font-extrabold tabular-nums text-[var(--r-green)] align-[-0.08em]">{b.from}</span> per person</p>
      <div className="mt-8 md:mt-10"><Thumbs items={pics} aspect="aspect-[4/3] md:aspect-[3/2]" /></div>
      <div className="mt-10 md:mt-12 flex flex-col gap-8 md:grid md:grid-cols-[minmax(0,1fr)_200px] md:gap-12">
        {b.text && <p className={BODY}>{inline(b.text)}</p>}
        {facts && <div className="border-t md:border-t-0 md:border-l border-[rgba(30,57,43,0.15)] pt-6 md:pt-0 md:pl-8"><Facts facts={facts} /></div>}
      </div>
      {/* Each of us in his own fold, the role in brackets, so readers learn who brings what (Pablo, 2026-12-03). */}
      <div className="mt-10 md:mt-12 border-t border-[rgba(30,57,43,0.15)]">
        {vs.map((v, i) => (
          <Fold key={i} name={id} title={`${who(v).first}'s take (${who(v).role})`}>
            <Voice v={v} people={people} rd={rd} />
          </Fold>
        ))}
        {pkg && (
          <Fold name={id} title={`Price breakdown · ${pkg.caption}`}>
            <Block b={{ ...pkg, collapsed: false, caption: undefined, bare: true }} rd={rd} />
            {notes.map((x, i) => <p key={i} className={`${BODY} mt-5 max-w-[64ch]`}>{inline(x.text)}</p>)}
          </Fold>
        )}
        {worth && (
          <Fold name={id} title={worth.label}>
            <ul className="flex flex-col gap-5">
              {worth.items.map((x) => (
                <li key={x.title}>
                  <span className="block text-[16px] font-semibold text-[var(--r-green)] mb-1">{x.title}</span>
                  <span className={`block ${BODY} max-w-[64ch]`}>{inline(x.text)}</span>
                </li>
              ))}
            </ul>
          </Fold>
        )}
      </div>
    </section>
  );
};

/* Reading mode's section list: a bar under the site header that stays while reading, naming the section in view. */
const ReadingNav = ({ items }) => {
  const [active, setActive] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    // The section in view is the last heading above a line a third of the way down the screen.
    const on = () => {
      const line = window.innerHeight / 3;
      let cur = null;
      items.forEach((i) => { const el = document.getElementById(i.id); if (el && el.getBoundingClientRect().top < line) cur = i.id; });
      setActive(cur);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [items]);
  const cur = items.find((i) => i.id === active);
  return (
    <nav aria-label="In this article" className="sticky top-[var(--rd-top,64px)] md:top-[76px] z-[40] -mx-5 md:mx-0 mb-10 bg-[var(--r-cream)] border-b border-[rgba(30,57,43,0.15)]">
      <details ref={ref} className="group px-5 md:px-0">
        <summary className="r-hit cursor-pointer list-none flex items-center justify-between gap-4 py-3 text-[14px]">
          <span className="min-w-0 truncate"><span className="text-[var(--r-ink-soft)]">Jump to</span>{cur && <span className="text-[var(--r-green)] font-medium"> · {cur.text}</span>}</span>
          <span aria-hidden="true" className="text-[var(--r-green)] text-[18px] leading-none group-open:rotate-45 transition-transform">+</span>
        </summary>
        <ol data-lenis-prevent className="pb-4 flex flex-col max-h-[60vh] overflow-y-auto">
          {items.map((i) => (
            <li key={i.id}>
              <a href={`#${i.id}`} onClick={() => { if (ref.current) ref.current.open = false; }} className={`block py-2 text-[15px] ${active === i.id ? "text-[var(--r-green)] font-medium" : "text-[var(--r-ink-soft)] hover:text-[var(--r-green)]"}`}>{i.text}</a>
            </li>
          ))}
        </ol>
      </details>
    </nav>
  );
};

/* How far into a long article the reader is: a thin bar along the top (articles marked longRead). */
const ReadingProgress = () => {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const el = document.querySelector("[data-article-body]");
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      setP(span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
  // Portalled to <body>: a wrapper of the page sets containment, which would pin a "fixed" bar to the page instead of the screen.
  return createPortal(
    <div aria-hidden="true" className="fixed top-0 inset-x-0 z-[105] h-[3px] pointer-events-none">
      <div className="h-full bg-[var(--r-green)] origin-left" style={{ transform: `scaleX(${p})` }} />
    </div>,
    document.body,
  );
};

/* The jump list: every section of the article, the one being read marked. */
export const Jumper = ({ items, label = "In this article" }) => {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean);
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-20% 0px -70% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label={label} className="flex flex-col gap-3">
      <span className="r-eyebrow text-[var(--r-ink-soft)]">{label}</span>
      <ol className="flex flex-col border-l border-[rgba(30,57,43,0.2)]">
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? "true" : undefined} className={`block -ml-px border-l-2 pl-4 py-1.5 text-[13px] leading-snug transition-colors ${active === i.id ? "border-[var(--r-green)] text-[var(--r-green)] font-medium" : "border-transparent text-[var(--r-ink-soft)] hover:text-[var(--r-green)]"}`}>
              {i.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
};

const KeepReading = ({ related }) =>
  related.length > 0 && (
    <section className="py-[100px] bg-[var(--r-cream-2)]">
      <SectionIntro as="p" title="Keep reading" link={<a href="/journal" className="r-link text-[var(--r-green)]">Journal</a>} />
      <div className="mt-[60px]">
        <CardRail label="Related stories">
          {related.map((r) => <Card key={r.slug} titleAs="span" href={`/journal/${r.slug}`} image={r.heroImage} eyebrow={typeLabel(r)} title={r.title} text={r.excerpt} cta="Read more" />)}
        </CardRail>
      </div>
    </section>
  );

export const RArticle = () => {
  const { slug: s } = useParams();
  const a = getArticleBySlug(s);
  useSeo({
    title: a?.metaTitle || "Journal | GOLF° IN MEXICO°",
    description: a?.metaDescription || "",
    canonical: `/journal/${a ? a.slug : s}`,
    image: a?.heroImage,
    jsonLd: a ? [articleSchema({ headline: a.h1 || a.title, description: a.metaDescription || a.excerpt, path: `/journal/${a.slug}`, image: a.heroImage, author: { type: "Person", name: a.author?.name }, ...(a.authors ? { authors: GUIDE_AUTHORS } : {}), datePublished: a.datePublished || "2026-05-01", dateModified: a.dateModified }), breadcrumbSchema([{ name: "Journal", path: "/journal" }, { name: a.title, path: `/journal/${a.slug}` }]),
      // The questions the article answers, as production marks them up (lost in the redesign, back 2026-11-05).
      ...(a.body.some((b) => b.type === "faq") ? [faqSchema(a.body.filter((b) => b.type === "faq").map(({ q, a: ans }) => ({ q, a: ans })))] : [])] : [],
  });
  const wide = useWide();
  const toc = useMemo(() => (a ? a.body.filter((b) => b.type === "h2" || b.type === "winner").map((b) => ({ id: slug(b.h2 || b.text), text: b.h2 || b.text })) : []), [a]);
  if (!a) return null;
  const related = getRelatedArticles(a.relatedArticles);
  const rd = !!a.reading && !wide;
  const glance = a.body.find((x) => x.type === "table");
  // A winner takes the voices, prices, notes and "Worth mentioning" that follow it into its own block.
  const renderBody = () => {
    const out = [];
    let w = 0;
    const winners = a.body.filter((x) => x.type === "winner").length;
    for (let i = 0; i < a.body.length; i += 1) {
      const b = a.body[i];
      if (b.type === "winner") {
        const rest = [];
        let k = i + 1;
        while (k < a.body.length && ["voices", "packages", "worth", "p"].includes(a.body[k].type)) { rest.push(a.body[k]); k += 1; }
        out.push(<WinnerGroup key={i} b={b} rest={rest} rd={rd} people={a.authors} facts={glance?.rows[w]} n={w + 1} total={winners} />);
        w += 1;
        i = k - 1;
      } else if (b.type === "h2" && b.aside) {
        // A method note ("How we priced"): set apart small, in a cream box, so the picks stay the main thing.
        const ps = [];
        let k = i + 1;
        while (k < a.body.length && a.body[k].type === "p") { ps.push(a.body[k]); k += 1; }
        out.push(
          <aside key={i} className={`max-w-[64ch] ${rd ? "mt-[72px]" : "mt-16 md:mt-24"} mb-6 bg-[var(--r-cream-2)] px-6 md:px-8 py-7`}>
            <h2 id={slug(b.text)} className="scroll-mt-36 text-[15px] font-semibold text-[var(--r-green)] mb-3">{b.text}</h2>
            {ps.map((x, j) => <p key={j} className="r-body text-[15px] leading-[1.65] text-[var(--r-ink-soft)] mt-2">{inline(x.text)}</p>)}
          </aside>,
        );
        i = k - 1;
      } else {
        out.push(<Block key={i} b={b} air={a.layout === "longread"} rd={rd} people={a.authors} prev={a.body[i - 1]} next={a.body[i + 1]} />);
      }
    }
    return out;
  };

  return (
    <main data-testid="page-article" className="bg-[var(--r-cream)] text-[var(--r-ink)]">
      {a.longRead && <ReadingProgress />}
      {/* Title, subtitle and author on the green band */}
      <header className="bg-[var(--r-green)] text-[var(--r-cream)] px-6 pt-[150px] md:pt-[190px] pb-[90px] md:pb-[120px]">
        <div className="max-w-[860px] mx-auto flex flex-col items-center text-center gap-6">
          <a href="/journal" className="r-eyebrow opacity-80 hover:opacity-100">Journal · {a.categoryLabel || typeLabel(a)}{a.destinationLabel && a.destinationLabel !== typeLabel(a) ? ` · ${a.destinationLabel}` : ""}</a>
          <h1 className="r-title text-[30px] md:text-[46px] leading-[1.08]">{a.h1 || a.title}</h1>
          <p className="r-body text-[16px] md:text-[18px] max-w-[640px] opacity-90">{a.subtitle}</p>
          <div className="flex items-center gap-4 mt-4">
            {a.authors?.some((x) => x.photo) ? (
              <span className="flex -space-x-3 shrink-0">
                {a.authors.map((x) => x.photo && <img key={x.name} src={x.photo} alt={x.name} className="w-12 h-12 rounded-full object-cover ring-2 ring-[var(--r-green)]" />)}
              </span>
            ) : (
              a.author?.photo && <img src={a.author.photo} alt="" className="w-12 h-12 rounded-full object-cover ring-1 ring-[rgba(251,249,243,0.4)]" />
            )}
            <div className="text-left">
              <div className="text-[13px] md:text-[14px] font-semibold">{a.authors ? a.authors.map((x) => x.name).join(" & ") : a.author?.name}</div>
              <div className="text-[12px] opacity-75">{a.authors ? a.authors.map((x) => x.role).join(" & ") : a.author?.role} · {a.pricesChecked ? `Prices checked ${a.pricesChecked}` : `Updated ${a.updated}`} · {a.readTimeMinutes} min read</div>
            </div>
          </div>
        </div>
      </header>

      {/* The picture, full width; a draft without one shows its note in a cream band instead. */}
      {a.heroImage ? (
      <div className="h-[62vh] md:h-[100vh] max-h-[900px] overflow-hidden bg-[var(--r-green)]">
        <img src={a.heroImage} alt={a.title} className="w-full h-full object-cover" />
      </div>
      ) : a.heroPlaceholder ? (
      <div className="h-[36vh] md:h-[50vh] bg-[var(--r-cream-2)] flex items-center justify-center p-6 text-center">{inline(a.heroPlaceholder)}</div>
      ) : null}

      {/* Text beside the sticky jump list */}
      <div data-article-body className="px-5 md:px-10 pt-[70px] md:pt-[100px] pb-10">
        <div className={rd ? "max-w-[720px] mx-auto" : "max-w-[1120px] mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-[80px]"}>
          {rd ? <ReadingNav items={toc} /> : (
          <details className="lg:hidden mb-10 border-y border-[rgba(30,57,43,0.2)] py-4">
            <summary className="r-hit cursor-pointer list-none r-eyebrow text-[var(--r-green)] flex justify-between">Jump to a section <span aria-hidden="true">+</span></summary>
            <ol className="mt-4 flex flex-col gap-2">
              {toc.map((i) => <li key={i.id}><a href={`#${i.id}`} className="text-[16px] text-[var(--r-green)]">{i.text}</a></li>)}
            </ol>
          </details>
          )}
          <article className="min-w-0">{renderBody()}</article>
          {!rd && (
          <aside className="hidden lg:block">
            <div className="sticky top-[110px]"><Jumper items={toc} /></div>
          </aside>
          )}
        </div>
      </div>

      {a.sources?.length > 0 && <Sources items={a.sources} note={`Web sources checked on ${a.updated}. Access and rates can change.`} />}

      <KeepReading related={related} />

      {!a.hideCloseBanner && (
      <SoftenedCall id="article-close" titleAs="p" image={a.heroImage} title="Free planning until your golf trip is right.">
        <p className="r-body text-[14px]">Perks you won&apos;t get booking direct. Planned by a golf agent and a pro golfer from Mexico.</p>
        <Concierge id="article-close" className="r-btn r-btn-light mt-2" />
      </SoftenedCall>
      )}
    </main>
  );
};

/* Topics come from the articles themselves: their type and their place, only those that have a story. */
export const RJournal = () => {
  useSeo({ title: "The Journal: Mexico Golf Guides & Stories | GOLF° IN MEXICO°", description: "Field notes from inside the game: trip playbooks, course access and the stories behind golf in Mexico, written by the people who plan and play it.", canonical: "/journal", jsonLd: [breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Journal", path: "/journal" }]), { "@context": "https://schema.org", "@type": "Blog", name: "The Journal", url: `${SITE_URL}/journal`, publisher: { "@id": `${SITE_URL}/#org` }, blogPost: ARTICLES.map((x) => ({ "@type": "BlogPosting", headline: x.h1 || x.title, url: `${SITE_URL}/journal/${x.slug}`, ...(x.author?.name ? { author: { "@type": "Person", name: x.author.name } } : {}) })) }] });
  const topics = useMemo(() => {
    const set = new Map();
    ARTICLES.forEach((a) => {
      set.set(`type:${a.articleType}`, typeLabel(a));
      if (a.destination && a.destination !== "planning" && a.destinationLabel) set.set(`place:${a.destination}`, a.destinationLabel);
    });
    return [["all", "All stories"], ...set.entries()];
  }, []);
  const [topic, setTopic] = useState("all");
  const shown = ARTICLES.filter((a) => topic === "all" || topic === `type:${a.articleType}` || topic === `place:${a.destination}`);
  const current = topics.find(([k]) => k === topic)?.[1];

  return (
    <main data-testid="page-journal" className="bg-[var(--r-cream)] text-[var(--r-ink)] pt-[130px] md:pt-[150px]">
      <div className="px-5 md:px-10 max-w-[1240px] mx-auto">
        <h1 className="r-title text-[34px] md:text-[48px] text-[var(--r-green)] text-center">{topic === "all" ? "Journal" : current}</h1>

        <div className="mt-10 md:mt-14 flex items-end justify-between gap-6 border-b border-[rgba(30,57,43,0.25)] pb-4">
          <label className="flex flex-col gap-1">
            <span className="r-eyebrow text-[var(--r-ink-soft)]">Topic</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className="bg-transparent text-[15px] text-[var(--r-green)] font-medium pr-6 py-1 outline-none cursor-pointer">
              {topics.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <span className="text-[12px] text-[var(--r-ink-soft)]">{shown.length} {shown.length === 1 ? "story" : "stories"}</span>
        </div>

        <ul data-testid="journal-grid" className="grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3 pt-10 pb-[120px]">
          {shown.map((a) => (
            <li key={a.slug}>
              <a href={`/journal/${a.slug}`} className="group flex flex-col">
                <div className="flex justify-between items-baseline border-t border-[rgba(30,57,43,0.35)] pt-2 pb-3 text-[13px]">
                  <span className="italic text-[var(--r-green)]">{typeLabel(a)}</span>
                  <span className="text-[var(--r-ink-soft)]">{a.destinationLabel && a.destinationLabel !== typeLabel(a) ? `${a.destinationLabel} · ` : ""}{a.readTimeMinutes} min</span>
                </div>
                <div className="aspect-square overflow-hidden bg-[var(--r-cream-2)]">
                  <img src={a.heroImage} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-[900ms] group-hover:scale-[1.04]" />
                </div>
                <h2 className="r-title text-[19px] md:text-[21px] text-[var(--r-green)] mt-5 leading-[1.2] group-hover:opacity-80">{a.title}</h2>
                <p className="r-body text-[14px] mt-3">{a.excerpt}</p>
                <span className="text-[12px] text-[var(--r-ink-soft)] mt-4">{a.author?.name} · {a.updated}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
};
