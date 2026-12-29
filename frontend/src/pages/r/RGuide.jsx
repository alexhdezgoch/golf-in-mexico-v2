import { useState } from "react";
import { useParams } from "react-router-dom";
import { useSeo, breadcrumbSchema, articleSchema, faqSchema } from "@/hooks/useSeo";
import { GuideVoices, voicesSchema } from "@/components/reverie/GuideVoices";
import tripsEn from "@/data/rtrips.json";
import tripsEsRaw from "@/data/es/rtrips.json";
import esPuntaMita from "@/data/es/guide-punta-mita.json";
import esMexicoCity from "@/data/es/guide-mexico-city.json";
import esCancun from "@/data/es/guide-cancun-riviera-maya.json";
import esVallarta from "@/data/es/guide-puerto-vallarta.json";
import esUnique from "@/data/es/guide-unique-destinations.json";
import { useLang, altLinks, localize, tripTypeLabel, esData, MXN_NOTE } from "@/i18n";

const tripsEs = esData(tripsEsRaw);
import { shortGuide, TRIP_PLACES, courseFeeRows } from "@/data/rguides";
import { GUIDE_AUTHORS } from "@/data/authors";
import { DESTINATIONS } from "@/data/siteNav";
import { trackLead } from "@/lib/analytics";
import { useHubspotForm } from "@/hooks/useHubspotForm";
import { FORM_KEYS } from "@/config/hubspot";
import ConsentNotice from "@/components/ConsentNotice";
import { GuideOverview, GuideCosts, GuideLogistics } from "@/components/reverie/GuideDepth";
import { PhotoHero, TitleBlock, SectionIntro, CardRail, Card, SoftenedCall, Board, Concierge } from "@/components/reverie/R";
import { PhotoBreak, Step, stepLabel, CourseGroups, BestCourse, Tournaments } from "@/components/reverie/GuideSteps";

/* The same photos each guide uses on the live site (its destination picture, then its photo slider), 2026-11-04. Back to the
   production photos on 2026-11-05 (the user: the published site's photos were curated by the team). */
const GUIDE_PHOTOS = {
  "punta-mita": ["/images/0wmultbm-dji-0048.webp", "/images/jdd69nak-punta-mita-drone.webp", "/images/uibfbgsu-punta-mita.webp"],
  "mexico-city": ["/images/g6r7fp45-golfinmexico-062.webp", "/images/duzvawrv-img-3845.webp", "/images/7240pgi5-screenshot-2026-06-10-at-1-53-33-p-m.webp"],
  "cancun-riviera-maya": ["/images/cancun/cancun-hero-tinto.webp", "/images/e9jy3mtt-6d0178a2-8a06-4752-bbe4-3ae6b5a70413-1-105-c.webp", "/images/newnok86-b9ce778b-517c-4a10-8f13-e5b8156efb2c-1-105-c.webp"],
  "puerto-vallarta": ["/images/gyf4bofm-d104455e-21a3-4a8e-8a51-72fdb3b5b227-1-105-c.webp", "/images/3z3gpvuk-81f3f231-303b-42ae-969b-440d82c25c70-1-105-c.webp", "/images/jbqxmvek-b9218c30-f95e-41c2-a24a-a9867eb4de7c-1-105-c.webp"],
  "unique-destinations": ["/images/dhz92vfa-golfinmexico-001-2.webp", "/media/courses/el-cortes-golf-club/02.jpg", "/images/national/region-unique-hill-green.webp"],
};

const STAY_PHOTOS = {
  "cancun-riviera-maya": [
    // Not the photos the course cards or the trip cards use (user, 2026-12-08: no photograph twice on the page).
    { src: "/media/stays/alila-mayakoba/04.jpg", credit: "Alila Mayakoba" },
    { src: "/media/courses/moon-palace-golf-course/02.jpg", credit: "Moon Palace Golf Club" },
    { src: "/media/stays/secrets-playa-mujeres/01.jpg", credit: "Secrets Playa Mujeres" },
  ],
};
/* The course table with the fee columns (guide v3): rows from courseFeeRows (src/data/rguides.js), shared with llms-full.txt. */
const feeRows = (g, es, link) => courseFeeRows(g).map(([c, design, access, fee, twilight, tour, source]) => [typeof c === "string" ? c : link(c), design, access, fee, twilight, tour ? (es ? "Sí" : "Yes") : "—", source]);
// The large photographs between the steps: [before the costs, after Step 1]. The close keeps photos[2]; no photograph shows large twice.
const BREAKS = {
  "cancun-riviera-maya": ["/images/cancun/green-flag.webp", "/images/cancun/bunker-blast.webp"],
  "punta-mita": ["/images/punta-mita/punta-mita-pacifico-tee-shot-tail-of-the-whale.webp", "/images/punta-mita/punta-mita-palms-ocean-bunker.webp"],
  "mexico-city": ["/images/mexico-city/hero-tree-bunker.webp", "/images/mexico-city/hero-greenkeeper-dawn.webp"],
  "puerto-vallarta": ["/images/puerto-vallarta/clubhouse-dusk.webp", "/images/puerto-vallarta/eighteenth-green-sunset.webp"],
  "unique-destinations": ["/media/courses/el-cortes-golf-club/04.jpg", "/media/courses/el-cortes-golf-club/03.jpg"],
};

/* Each guide in Spanish (user, 2026-11-16): shortGuide(slug) translated, same shape (src/data/es). */
const ES_GUIDES = esData({ "punta-mita": esPuntaMita, "mexico-city": esMexicoCity, "cancun-riviera-maya": esCancun, "puerto-vallarta": esVallarta, "unique-destinations": esUnique });

/* The short destination guide (2026-11-03), the Los Cabos layout for every other guide: the answer with three facts, the
   course table with each name linked to its page, which courses can I play, which is best, when to play, the questions,
   then trips and the call. Data: src/data/rguides.js (the published guide plus the approved rules). Course names are never
   headings here, and "trip" or "packages" never title a section, so the course pages and golf packages pages keep theirs. */

const Newsletter = ({ id, region, title, body, es }) => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { submit, submitting, error, honeypotProps } = useHubspotForm(FORM_KEYS.hub_playbook);
  const onSubmit = async (e) => {
    e.preventDefault();
    if (!(await submit({ email, region }))) return;
    setSent(true);
    trackLead({ form: FORM_KEYS.hub_playbook, placement: id, region });
  };
  return (
    <section data-testid={id} className="px-5 md:px-10 py-[70px] bg-[var(--r-cream-2)]">
      <div className="max-w-[1100px] mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-8">
        <div className="max-w-[520px] flex flex-col gap-3">
          <p className="r-title text-[20px] md:text-[22px] text-[var(--r-green)]">{title}</p>
          <p className="r-body text-[14px]">{body}</p>
        </div>
        <div className="flex flex-col gap-3 md:w-[420px]">
          {sent ? (
            <p className="r-title text-[16px] text-[var(--r-green)]">{es ? "Ya estás en la lista." : "You're on the list."}</p>
          ) : (
            <form onSubmit={onSubmit} className="flex gap-2">
              <input {...honeypotProps} name="company_website" />
              <label htmlFor={`${id}-email`} className="sr-only">{es ? "Correo" : "Email"}</label>
              <input id={`${id}-email`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={es ? "tu@correo.com" : "your@email.com"} className="flex-1 min-w-0 bg-white border border-[rgba(30,57,43,0.25)] focus:border-[var(--r-green)] px-4 py-3 text-[14px] outline-none" />
              <button type="submit" disabled={submitting} className="r-btn disabled:opacity-60">{submitting ? "…" : es ? "Quiero recibirlo" : "Keep me in the loop"}</button>
            </form>
          )}
          {error && !sent && <p className="text-[12px] text-[#a3352b]">{error}</p>}
          {!sent && <ConsentNotice tone="light" testid={`${id}-consent`} className="max-w-sm" />}
        </div>
      </div>
    </section>
  );
};

const RGuide = ({ slug: forced }) => {
  const params = useParams();
  const slug = forced || params.slug;
  const lang = useLang();
  const es = lang === "es";
  const L = (p) => localize(p, lang);
  const trips = es ? tripsEs : tripsEn;
  const g = es && ES_GUIDES[slug] ? ES_GUIDES[slug] : shortGuide(slug);
  const path = `/destinations/${slug}`;
  const photos = GUIDE_PHOTOS[slug] || [];
  const dest = DESTINATIONS.find((d) => d.to === `/destinations/${slug}`);
  useSeo(
    g
      ? {
          title: g.seoTitle,
          description: g.seoDescription,
          canonical: L(path),
          alternates: altLinks(path),
          image: `/og/guide-${slug}.jpg`,
          jsonLd: [
            articleSchema({ headline: g.seoTitle.replace(/ \| GOLF° IN MEXICO°$/, ""), description: g.answer, path: L(path), image: g.heroPhoto || dest?.image, authors: GUIDE_AUTHORS, datePublished: "2026-05-01", dateModified: g.dateModified || "2026-11-03" }),
            breadcrumbSchema([{ name: es ? "Inicio" : "Home", path: L("/") }, { name: es ? "Destinos" : "Destinations", path: L("/destinations") }, { name: g.name, path: L(path) }]),
            ...(g.faqs.length ? [faqSchema(g.faqs.map(([q, a]) => ({ q, a })))] : []),
            ...voicesSchema(slug),
          ],
        }
      : {}
  );
  if (!g) return null;
  const unlinked = g.courses.filter((c) => !c.page && c.note);
  const places = TRIP_PLACES[slug] || [];
  const here = trips.filter((t) => places.includes(t.destination));
  const link = (c) => (c.page ? <a href={c.page.href} className="underline underline-offset-2 hover:opacity-70">{c.name}</a> : c.name);
  const unique = slug === "unique-destinations";
  // Cancún groups its courses by the kind of round; the other guides group them by who can play. Same layout for all (2026-12-29).
  const byType = Array.isArray(g.types) && g.types.length > 0;
  const step = (n, label) => (byType ? label : stepLabel(n, label, es));
  const card = (c) => ({ name: c.page?.name || c.name, href: c.page?.href, photo: c.page?.photo?.src, credit: c.page?.photo?.credit });

  return (
    <main data-testid="page-guide" className="bg-[var(--r-cream)] text-[var(--r-ink)]">
      <PhotoHero image={photos[0] || g.heroPhoto || dest?.image} alt={es ? `Golf en ${g.name}` : `Golf in ${g.name}`} />

      {/* 1 · The answer, with three facts */}
      <TitleBlock eyebrow={es ? `Guía de destino · ${g.name}` : `Destination guide · ${g.name}`} title={g.title} facts={g.facts}>
        <span className="r-eyebrow text-[var(--r-ink-soft)]">{es ? "Respuesta corta" : "Short answer"}</span>
        <p className="r-body text-[16px] max-w-[700px]">{g.answer}</p>
        {g.brandNote && <p className="r-body text-[16px] max-w-[700px]">{g.brandNote}</p>}
        {g.byline && <p className="text-[12px] text-[var(--r-ink-soft)]">{g.byline} · {es ? `Actualizado en ${g.updated || "noviembre de 2026"}` : `Updated ${g.updated || "November 2026"}`}</p>}
      </TitleBlock>
      {/* The full-width hero above, then a different large photograph under the three facts (user, 2026-12-08). */}
      <PhotoBreak src={photos[1]} alt={es ? `Un campo de golf en ${g.name}` : `A golf course in ${g.name}`} />

      {/* 1b · The agent and the player (2026-11-05) */}
      <GuideVoices slug={slug} />

      {/* One order for every guide: base → courses → who can play or kind of round → where to stay → getting around → costs → when to go. */}
      <GuideOverview {...g.overview} label={step(1, g.overview.label)} center />
      <PhotoBreak src={(BREAKS[slug] || [])[1]} alt={es ? `Golf en ${g.name}` : `Golf in ${g.name}`} />
      {/* 2 · The courses: one table with the green fee, twilight and source of each (user, 2026-12-08: no second fee table) */}
      <section id="courses" data-testid="guide-courses" className="pb-[100px] md:pb-[140px] scroll-mt-24">
        {!byType && <Step n={2} />}
        <SectionIntro title={es ? `Campos de golf en ${g.name}: green fees y acceso` : `${g.name} golf courses, green fees and access`} />
        <div className="mt-[50px]">
          {g.feeTable ? (
            <Board
              caption={es ? `Campos de golf en ${g.name}: diseño, quién puede jugar, green fee, twilight, sede de tour y fuente` : `${g.name} golf courses: design, who can play, green fee, twilight, tour venue and source`}
              head={es ? ["Campo", "Diseño", "Quién puede jugar", "Green fee", "Twilight", "Sede de tour", "Fuente"] : ["Course", "Design", "Who can play", "Green fee", "Twilight", "Tour venue", "Source"]}
              rows={feeRows(g, es, link)}
              wide
            />
          ) : (
            <Board
              caption={es ? `Campos de golf en ${g.name}: diseño, quién puede jugar, green fee y torneos profesionales` : `${g.name} golf courses: design, who can play, green fee and professional tournaments hosted`}
              head={es ? (unique ? ["Campo", "Dónde", "Diseño", "Quién puede jugar", "Green fee"] : ["Campo", "Diseño", "Quién puede jugar", "Green fee", "Sede de tour"]) : unique ? ["Course", "Where", "Design", "Who can play", "Green fee"] : ["Course", "Design", "Who can play", "Green fee", "Tour venue"]}
              rows={g.courses.map((c) => (unique ? [link(c), c.place, c.design, c.access, c.fee] : [link(c), c.design, c.access, c.fee, c.tournament === "—" ? "—" : es ? "Sí" : "Yes"]))}
              wide
            />
          )}
          <p className="r-body text-[12px] text-center text-[var(--r-ink-soft)] mt-5 px-6 max-w-[800px] mx-auto">
            {g.feeTable
              ? `${g.costs.intro || ""} ${es ? `Revisados el ${g.feesCheckedOn}. ${MXN_NOTE}` : `Checked ${g.feesCheckedOn}; confirmed in writing before you book.`}`.trim()
              : es ? `Green fees de 2026, confirmados por escrito antes de reservar. ${MXN_NOTE}` : "Green fees as of 2026, confirmed in writing before you book."}
          </p>
        </div>
        {unlinked.length > 0 && (
          <div className="mt-12 px-5 md:px-10">
            <dl className="mx-auto max-w-[1100px] grid gap-8 md:grid-cols-2">
              {unlinked.map((c) => (
                <div key={c.name} className="flex flex-col gap-2 border-t border-[rgba(30,57,43,0.2)] pt-4">
                  <dt className="r-title text-[14px] text-[var(--r-green)]">{c.name}</dt>
                  <dd className="r-body text-[14px]">{c.note}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      {byType ? (
        <CourseGroups
          id="course-types"
          testid="guide-types"
          title={es ? "Los campos, según la ronda que busca tu grupo" : "The courses, by the kind of round you want"}
          groups={g.types.map((tp) => ({ label: tp.label, intro: tp.intro, items: tp.items.map((c) => ({ ...card(c), name: c.name, specs: c.specs, note: c.note })) }))}
        />
      ) : (
        <CourseGroups
          testid="guide-access"
          title={g.groups.length > 1 && (es ? "¿Qué campos puedo jugar?" : "Which courses can I play?")}
          paragraphs={g.access}
          groups={g.groups.map(([label, list]) => ({ label: g.groups.length > 1 ? label : null, items: list.map((c) => ({ ...card(c), specs: unique ? c.place : c.design, cta: es ? "Ver campo" : "View course" })) }))}
        />
      )}
      {!byType && g.best && <BestCourse title={es ? `¿Cuál es el mejor campo de ${g.name}?` : `Which is the best course in ${g.name}?`} body={g.best} />}
      {!byType && g.hosts.length > 0 && (
        <Tournaments
          className={g.best ? "" : "pt-[100px] md:pt-[140px]"}
          title={es ? "¿Qué campos han sido sede de torneos profesionales?" : "Which courses have hosted professional tournaments?"}
          items={g.hosts.map((c) => ({ key: c.name, name: link(c), body: c.tournament }))}
        />
      )}
          {g.stay && (
            <section id="where-to-stay" data-testid="guide-stay" className="px-5 md:px-10 py-[100px] md:py-[140px] scroll-mt-24">
              <div className="max-w-[1200px] mx-auto flex flex-col gap-[70px]">
                <div className="max-w-[760px] mx-auto flex flex-col items-center text-center gap-4">
                  {g.stay.label && <span className="r-eyebrow text-[var(--r-ink-soft)]">{g.stay.label}</span>}
                  <h2 className="r-title text-[26px] md:text-[34px] text-[var(--r-green)]">{[g.stay.pre, g.stay.em].filter(Boolean).join(" ")}</h2>
                  {g.stay.intro && <p className="r-body text-[16px]">{g.stay.intro}</p>}
                </div>
                <div className="grid gap-x-8 gap-y-14 md:grid-cols-3">
                  {g.stay.items.map(([st, sb], i) => {
                    const ph = (STAY_PHOTOS[slug] || [])[i];
                    return (
                      <div key={st} className="flex flex-col">
                        {ph && (
                          <div className="relative aspect-[2/3] overflow-hidden bg-[var(--r-cream-2)]">
                            <img src={ph.src} alt={st} loading="lazy" className="w-full h-full object-cover" />
                            <span className="absolute left-2 bottom-2 text-[11px] text-white/85 bg-black/30 px-1.5 py-0.5">{ph.credit}</span>
                          </div>
                        )}
                        <h3 className="r-title text-[19px] text-[var(--r-green)] mt-6">{st}</h3>
                        <p className="r-body text-[15px] mt-3">{sb}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
          <GuideLogistics {...g.logistics} label={step(3, g.logistics.label)} center />
          {!g.driveTable && <div className="h-[40px] md:h-[80px]" />}
          {g.driveTable && (
            <div className="pb-[100px] md:pb-[140px]">
              <Board
                caption={es ? "Tiempo en auto desde el aeropuerto de Cancún (CUN) a cada campo" : "Drive time from Cancun airport (CUN) to each course"}
                head={es ? ["Desde CUN a", "Zona", "Tiempo"] : ["From CUN to", "Area", "Time"]}
                rows={g.driveTable}
              />
            </div>
          )}
          <PhotoBreak src={(BREAKS[slug] || [])[0]} alt={es ? `Golf en ${g.name}` : `Golf in ${g.name}`} />
          <GuideCosts {...g.costs} label={step(4, g.costs.label)} boxed intro={g.allIn ? null : g.costs.intro} link={g.costs.packages && <a href={g.costs.packages} className="r-link self-center text-[var(--r-green)]">{es ? `Paquetes de golf en ${g.name}` : `${g.name} golf packages`}</a>}>
            {g.allIn && (
              <Board
                caption={es ? `Costo all-in más bajo y más alto por persona en ${g.name}: 4 noches, 3 rondas` : `Lowest and highest all-in cost per person in ${g.name}: 4 nights, 3 rounds`}
                head={es ? ["Concepto", "Más bajo", "Más alto", "Notas"] : ["Item", "Lowest all-in", "Highest all-in", "Notes"]}
                rows={g.allIn}
              />
            )}
          </GuideCosts>
      {/* 5 · When to play */}
      {g.seasons.length > 0 && (
        <section id="season" data-testid="guide-season" className="py-[100px] md:py-[140px] scroll-mt-24">
          {!byType && <Step n={5} />}
          <SectionIntro title={es ? "Cuándo jugar." : "When to play."} />
          <div className="mt-[50px] px-5 md:px-10 mx-auto max-w-[1100px] grid gap-8 md:grid-cols-3">
            {g.seasons.map(([t, sub, b]) => (
              <div key={t} className="flex flex-col gap-2 border-t border-[rgba(30,57,43,0.2)] pt-4">
                <h3 className="r-title text-[17px] text-[var(--r-green)]">{t}</h3>
                <span className="text-[12px] font-semibold text-[var(--r-ink-soft)]">{sub}</span>
                <p className="r-body text-[14px]">{b}</p>
              </div>
            ))}
          </div>
        </section>
      )}


      {/* Tournaments and best course: in the course table and the questions (user, 2026-12-08: no repeated sections) */}
          {g.verify && (
            <section id="how-we-verify" data-testid="guide-verify" className="px-6 py-[90px]">
              <div className="max-w-[760px] mx-auto flex flex-col gap-4">
                <h2 className="r-title text-[24px] md:text-[28px] text-[var(--r-green)]">{g.verify.title}</h2>
                <p className="r-body text-[16px]">{g.verify.body}</p>
              </div>
            </section>
          )}

      {/* 6 · Questions (FAQPage) */}
      {g.faqs.length > 0 && (
        <section id="faq" data-testid="guide-faq" className="bg-[var(--r-green)] text-[var(--r-cream)] px-6 py-[90px] md:py-[110px]">
          <div className="max-w-[760px] mx-auto flex flex-col items-center text-center gap-5">
            <h2 className="r-title text-[26px] md:text-[34px]">{es ? "Tus preguntas, respondidas." : "Your questions, answered."}</h2>
            <div className="w-full mt-6 text-left border-t border-[rgba(251,249,243,0.25)]">
              {g.faqs.map(([q, a, more]) => (
                <details key={q} className="group border-b border-[rgba(251,249,243,0.25)]">
                  <summary className="cursor-pointer list-none flex justify-between gap-6 py-5 r-title text-[14px]">
                    <h3>{q}</h3><span aria-hidden="true" className="transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="r-body text-[15px] pb-5 opacity-90">{a}{more && <> {es ? "Presupuestos completos:" : "Full trip budgets:"} <a href={more.href} className="underline underline-offset-2">{more.label}</a>.</>}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7 · Where to go next: links only */}
      {here.length > 0 && (
        <section data-testid="guide-next" className="py-[100px]">
          <SectionIntro as="p" title={es ? "Explora viajes" : "Explore trips"} link={<a href={L("/trips")} className="r-link text-[var(--r-green)]">{es ? "Todos los viajes" : "All trips"}</a>} />
          <div className="mt-[60px]">
            <CardRail label={es ? `Viajes en ${g.name}` : `${g.name} trips`}>
              {here.map((t) => <Card key={t.slug} titleAs="span" href={L(`/trips/${t.slug}`)} image={t.photo || t.image} credit={t.photo ? t.photoCredit : undefined} eyebrow={tripTypeLabel(t.type, lang)} title={t.title} cta={es ? "Ver viaje" : "View trip"} />)}
            </CardRail>
          </div>
        </section>
      )}

      {g.newsletter && <Newsletter id="guide-loop" region={slug} title={g.newsletterTitle} body={g.newsletter} es={es} />}

      <SoftenedCall id="guide-close" titleAs="p" sharp image={photos[2] || dest?.image || g.heroPhoto} title={es ? "Planeación gratis hasta que tu viaje de golf quede perfecto." : "Free planning until your golf trip is right."}>
        <p className="r-body text-[14px]">{es ? "Beneficios que no consigues reservando directo. Planeado por un agente de golf y un golfista profesional mexicanos." : "Perks you won't get booking direct. Planned by a golf agent and a pro golfer from Mexico."}</p>
        <Concierge id="guide-close" className="r-btn r-btn-light mt-2" />
      </SoftenedCall>

      {g.sources.length > 0 && (
        <section className="px-5 md:px-10 py-16">
          <div className="max-w-[1100px] mx-auto border-t border-[rgba(30,57,43,0.15)] pt-8 flex flex-col gap-2">
            <span className="r-eyebrow text-[var(--r-ink-soft)]">{es ? "Fuentes" : "Sources"}</span>
            <ul className="flex flex-col gap-1.5">
              {g.sources.map((s) => <li key={s} className="r-body text-[13px]">{s}</li>)}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
};

export default RGuide;
