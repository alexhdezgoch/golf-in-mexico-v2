import { useLang } from "@/i18n";

/* The Cancún guide's layout, shared by every guide (user, 2026-12-29: "aplica ese mismo diseño a todos los guides sin
   modificar contenido"): large contained photographs between the steps and portrait course cards in a grid. */

export const PhotoBreak = ({ src, alt, eager }) =>
  src ? (
    <figure className="px-5 md:px-10 pb-[100px] md:pb-[140px]">
      <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} className="mx-auto block w-full max-w-[1100px] aspect-[3/2] object-cover" />
    </figure>
  ) : null;

/** "Step 2 · The corridor": the number the Cancún guide shows over its sections, before the guide's own label. */
export const stepLabel = (n, label, es) => [`${es ? "Paso" : "Step"} ${n}`, label].filter(Boolean).join(" · ");

export const Step = ({ n }) => {
  const es = useLang() === "es";
  return <p className="r-eyebrow text-center text-[var(--r-ink-soft)] mb-4 px-6">{stepLabel(n, null, es)}</p>;
};

const cols = (n) =>
  n >= 4 ? "sm:grid-cols-2 lg:grid-cols-4" : n === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : n === 2 ? "sm:grid-cols-2 max-w-[800px] mx-auto w-full" : "max-w-[380px] mx-auto w-full";

/* One group of courses under its heading. A course with no photograph gets a green block with its name, never another
   course's picture. items: [{ name, href, photo, credit, specs, note, cta }] */
export const CourseGroup = ({ label, intro, items }) => {
  const es = useLang() === "es";
  return (
    <div className="flex flex-col gap-10">
      {label && <div className="max-w-[700px] mx-auto flex flex-col items-center text-center gap-3">
        <h3 className="r-title text-[22px] md:text-[26px] text-[var(--r-green)]">{label}</h3>
        {intro && <p className="r-body text-[15px]">{intro}</p>}
      </div>}
      {/* On a phone, cards without a note go two by two; with a note (Cancún) they keep the full width. */}
      <ol className={`grid ${items.length > 1 && !items.some((c) => c.note) ? "grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-8 sm:gap-y-14" : "gap-x-8 gap-y-14"} ${cols(items.length)}`}>
        {items.map((c) => (
          <li key={c.name} className="flex flex-col">
            {c.photo ? (
              <a href={c.href} className="group relative block aspect-[2/3] overflow-hidden bg-[var(--r-cream)]">
                <img src={c.photo} alt={c.name} loading="lazy" className="w-full h-full object-cover transition-transform duration-[900ms] group-hover:scale-[1.04]" />
                {c.credit && <span className="absolute left-2 bottom-2 text-[11px] text-white/85 bg-black/30 px-1.5 py-0.5">{c.note ? "" : es ? "Foto: " : "Photo: "}{c.credit}</span>}
              </a>
            ) : (
              <div aria-hidden="true" className="aspect-[2/3] bg-[var(--r-green)] flex items-center justify-center p-4 sm:p-8 text-center">
                <span className="r-title text-[16px] sm:text-[20px] text-[var(--r-cream)]">{c.name}</span>
              </div>
            )}
            {c.specs && <span className="r-eyebrow text-[var(--r-ink-soft)] mt-6">{c.specs}</span>}
            <span className={`r-title ${c.note ? "text-[19px]" : "text-[15px] sm:text-[19px]"} text-[var(--r-green)] ${c.specs ? "mt-3" : "mt-6"}`}>{c.href ? <a href={c.href} className="hover:opacity-70">{c.name}</a> : c.name}</span>
            {c.note && <p className="r-body text-[14px] mt-3">{c.note}</p>}
            {c.cta && c.href && <a href={c.href} aria-label={`${c.cta}: ${c.name}`} className="r-link self-start text-[var(--r-green)] mt-5">{c.cta}</a>}
          </li>
        ))}
      </ol>
    </div>
  );
};

/** The band that holds the groups: heading, the guide's own paragraphs, then each group. */
export const CourseGroups = ({ id, testid, title, paragraphs = [], groups }) => (
  <section id={id} data-testid={testid} className="py-[100px] md:py-[140px] bg-[var(--r-cream-2)] px-5 md:px-10 scroll-mt-24">
    {title && <div className="max-w-[866px] mx-auto px-1 md:px-6 flex flex-col items-center text-center gap-5">
      <h2 className="r-title text-[26px] md:text-[34px] text-[var(--r-green)]">{title}</h2>
      {paragraphs.map((p) => <p key={p.slice(0, 24)} className="r-body text-[16px] max-w-[700px]">{p}</p>)}
    </div>}
    <div className={`${title ? "mt-[70px]" : ""} mx-auto max-w-[1200px] flex flex-col gap-[100px]`}>
      {groups.map((g) => <CourseGroup key={g.label || "all"} {...g} />)}
    </div>
  </section>
);

/** Best course and tournaments: centred, on the page's ground. */
export const BestCourse = ({ title, body }) => (
  <section id="guide-best" data-testid="guide-best" className="px-6 py-[100px] md:py-[140px]">
    <div className="max-w-[760px] mx-auto flex flex-col items-center text-center gap-5">
      <h2 className="r-title text-[26px] md:text-[34px] text-[var(--r-green)]">{title}</h2>
      <p className="r-body text-[16px]">{body}</p>
    </div>
  </section>
);

export const Tournaments = ({ title, items, className = "" }) => (
  <section id="guide-tournaments" data-testid="guide-tournaments" className={`px-5 md:px-10 pb-[100px] md:pb-[140px] ${className}`}>
    <div className="max-w-[1100px] mx-auto flex flex-col gap-[50px]">
      <h2 className="max-w-[760px] mx-auto text-center r-title text-[26px] md:text-[34px] text-[var(--r-green)]">{title}</h2>
      <ul className={`grid gap-8 ${items.length === 1 ? "max-w-[520px] mx-auto w-full" : items.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
        {items.map(({ key, name, body }) => (
          <li key={key} className="flex flex-col gap-2 border-t border-[rgba(30,57,43,0.2)] pt-4">
            <span className="r-title text-[15px] text-[var(--r-green)]">{name}</span>
            <span className="r-body text-[14px]">{body}</span>
          </li>
        ))}
      </ul>
    </div>
  </section>
);
