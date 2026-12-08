import { SITE_URL } from "@/hooks/useSeo";
import { GUIDE_VOICES, GUIDE_VOICES_ES } from "@/data/guideVoices";
import { useLang } from "@/i18n";
import { PABLO, JOSE } from "@/data/authors";

/* Each line as a Quotation spoken by its author, part of the guide page, so answer engines can attribute it. */
export const voicesSchema = (slug) =>
  (GUIDE_VOICES[slug] || []).map((v) => ({
    "@context": "https://schema.org",
    "@type": "Quotation",
    text: v.text,
    spokenByCharacter: { "@type": "Person", name: v.name, jobTitle: v.role === "The agent" ? "Golf agent, founder of GOLF° IN MEXICO°" : "Professional golfer" },
    // The guide Article names its page with mainEntityOfPage (no @id), so the quote points at the same page URL.
    isPartOf: { "@type": "WebPage", url: `${SITE_URL}/destinations/${slug}` },
  }));

/* The two lines under the guide's answer: quiet, side by side on wide screens, no boxes (keep the redesign minimal). */
export const GuideVoices = ({ slug, featured = false }) => {
  const es = useLang() === "es";
  const voices = (es ? GUIDE_VOICES_ES : GUIDE_VOICES)[slug] || [];
  if (!voices.length) return null;
  // Guide v3 (user, 2026-12-08): the opinion sits apart from the short answer, on its own band, and each line shows
  // who says it: photo, name and role, like a byline.
  if (featured) {
    const photo = (name) => [PABLO, JOSE].find((a) => a.name === name)?.image;
    return (
      <section data-testid="guide-voices" className="px-5 md:px-10 py-[80px] bg-[var(--r-cream-2)]">
        <div className="mx-auto max-w-[1100px] flex flex-col gap-10">
          <h2 className="r-eyebrow text-[var(--r-ink-soft)]">{es ? "Nuestra opinión" : "Our take"}</h2>
          <div className={`grid gap-12 ${voices.length > 1 ? "md:grid-cols-2" : ""}`}>
            {voices.map((v) => (
              <figure key={v.role} className="flex flex-col gap-5">
                <blockquote className="r-title normal-case text-[18px] md:text-[21px] leading-[1.4] text-[var(--r-green)]">“{v.text}”</blockquote>
                <figcaption className="flex items-center gap-3">
                  {photo(v.name) && <img src={photo(v.name)} alt={v.name} width="48" height="48" loading="lazy" className="w-12 h-12 rounded-full object-cover" />}
                  <span className="flex flex-col">
                    <span className="r-title text-[14px] text-[var(--r-green)]">{v.name}</span>
                    <span className="text-[12px] text-[var(--r-ink-soft)]">{v.role}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section data-testid="guide-voices" className="px-5 md:px-10 pb-[90px]">
      <div className={`mx-auto max-w-[1100px] grid gap-10 ${voices.length > 1 ? "md:grid-cols-2" : ""}`}>
        {voices.map((v) => (
          <figure key={v.role} className="flex flex-col gap-4 border-t border-[rgba(30,57,43,0.2)] pt-6">
            <figcaption className="r-eyebrow text-[var(--r-ink-soft)]">{v.role} · {v.name}</figcaption>
            <blockquote className="r-title normal-case text-[18px] md:text-[21px] leading-[1.4] text-[var(--r-green)]">“{v.text}”</blockquote>
          </figure>
        ))}
      </div>
    </section>
  );
};
