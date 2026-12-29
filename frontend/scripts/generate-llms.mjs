/**
 * generate-llms.mjs — single source of truth for the site's crawler text files.
 *
 * Reads the content data modules (src/data/hubs.js, src/data/articles.js) and
 * emits, into public/:
 *   - llms.txt        curated markdown index (the llmstxt.org convention)
 *   - llms-full.txt   full editorial corpus as clean markdown
 *   - sitemap.xml     every real route, lastmod from git per content file
 *   - index.md        the homepage as markdown, served by middleware.js when a
 *                     client sends Accept: text/markdown
 *
 * Why esbuild: `frontend` is a CommonJS CRA package, but the data files use ESM
 * `export const`. esbuild bundles each module to ESM in-memory; we write it to a
 * temp .mjs and import it. The data files have zero imports, so this is safe.
 *
 * Runs as the first step of `yarn build`, because it used to be manual-only and
 * the committed output silently drifted from the content for weeks — llms-full.txt
 * kept serving retired "download the guide" copy that the site no longer showed.
 * The original reason for keeping it out of `build` still stands, though: a failure
 * here must never block a deploy. So the build step is `|| true` — if this script
 * dies, the deploy proceeds with the committed files (the old behavior) and the
 * build log carries the error. Also run it directly with `yarn generate:seo`, and
 * commit the output so the files are correct even on a build that skipped it.
 */

import { build } from "esbuild";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "src", "data");
const PUBLIC = path.join(ROOT, "public");
const BASE = "https://golf-in-mexico.com";
const TODAY = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

// ---- sitemap lastmod ------------------------------------------------------
// lastmod must be the date the PAGE's content actually changed, never the build
// date. Stamping today on all 15 URLs every deploy tells Google 15 pages changed
// when none did, and Google openly discounts lastmod it finds unreliable — so a
// wrong date is worse than no date. We take it from git, per content file.
//
// This repo is a shallow clone (and Vercel's is shallower), so `git log` can
// collapse every file onto the deploy commit's date. That's the same lie in a
// different hat, so we detect it and omit lastmod instead. Omitted lastmod is
// well-defined: crawlers fall back to their own change detection.
//
// Two independent guards, because a shallow clone lies in two ways:
//   1. CLONE FLOOR (below). History stops at a boundary commit, so every file
//      whose last real change predates the boundary reports the BOUNDARY's date
//      instead of its own. Vercel's clone floored 8 URLs at 2026-07-14 when they
//      had really last changed 06-29/07-03 — dates plausible enough that nothing
//      downstream noticed. Any file sitting exactly on the floor is therefore
//      unknowable, and we omit its lastmod.
//   2. TOTAL COLLAPSE (further down). Every file lands on one date, or on none.
const gitDate = (relPath) => {
  // A route with no ROUTE_SOURCE entry lands here as undefined. Bail rather than
  // hand undefined to execFileSync, so adding a route without mapping it costs
  // that route its lastmod instead of throwing mid-build.
  if (!relPath) return null;
  try {
    return execFileSync("git", ["log", "-1", "--format=%cs", "--", relPath], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim() || null;
  } catch {
    return null; // no git, no history for the path, or a detached build env
  }
};

// The clone floor: the date(s) of the commits where this clone's history is cut
// off, but ONLY when the repository is shallow. In a full clone the oldest commit
// is a real boundary of the project's own history, not of the clone, so a file
// legitimately dated there is telling the truth and must be left alone — hence
// the is-shallow gate.
//
// The floor is the BOUNDARY commit's date, not the oldest date in the clone. In a
// shallow clone the grafts are exactly the parentless commits, so ask git for
// those (plural: a merge inside the clone window can leave several). Taking the
// minimum date instead inverts the guard whenever dates aren't monotonic — the
// ordinary "branch merged a week after its commits were written" shape: with
// commits 01-11, 02-12, 03-13 plus a tip backdated to 01-01, a --depth 2 clone
// floors at the 03-13 boundary, yet the minimum is 01-01. That would null the one
// date that was TRUE and publish the two that were FALSE.
const cloneFloorDates = () => {
  const git = (args) => {
    try {
      return execFileSync("git", args, {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return null;
    }
  };
  if (git(["rev-parse", "--is-shallow-repository"]) !== "true") return null;
  const dates = (git(["log", "--max-parents=0", "--format=%cs", "HEAD"]) || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return dates.length ? new Set(dates) : null;
};

// Route content sources. A hub page's words live in hubs.js, not in the shared
// template that renders them, so that's the file whose date matters.
const ROUTE_SOURCE = {
  "/": "src/pages/Home.jsx",
  "/es": "src/pages/Home.jsx",
  "/destinations": "src/pages/Destinations.jsx",
  "/journal": "src/pages/Journal.jsx",
  "/courses": "src/pages/Courses.jsx",
  "/trips": "src/data/rtrips.json",
  "/trip-builder": "src/pages/TripBuilder.jsx",
  "/about": "src/pages/About.jsx",
  "/gallery": "src/data/gallery.json",
  "/contact": "src/pages/Contact.jsx",
  // Both legal routes render from one bilingual content module, so they share
  // its date — the policy text is what changes, not the component.
  "/privacy": "src/data/privacy.js",
  "/aviso-de-privacidad": "src/data/privacy.js",
  // Pablo's three bookable package pages + the Mexico City waitlist + the
  // national page — ported near-verbatim into their own components rather
  // than data/landings.js, so they need explicit entries here too.
  "/destinations/cancun-riviera-maya/golf-packages": "src/data/packagePages.js",
  "/destinations/los-cabos/golf-packages": "src/data/packagePages.js",
  "/destinations/puerto-vallarta/golf-packages": "src/data/packagePages.js",
  "/destinations/punta-mita/golf-packages": "src/data/packagePages.js",
  "/golf-packages": "src/pages/packages/PackageNationalPage.jsx",
};
const HUB_SOURCE = "src/data/hubs.js";
const ARTICLE_SOURCE = "src/data/articles.js";
const LANDING_SOURCE = "src/data/landings.js";

// Load an ESM data module by bundling it to a temp file and importing it.
async function loadData(file) {
  const result = await build({
    entryPoints: [path.join(DATA, file)],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  const tmp = path.join(
    os.tmpdir(),
    `gimdata-${file.replace(/\W/g, "_")}-${process.pid}.mjs`,
  );
  fs.writeFileSync(tmp, result.outputFiles[0].text);
  try {
    return await import(pathToFileURL(tmp).href);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// ── static page copy that isn't in the data files ──────────────────────────
// The brand's one identity statement: the same words in the Organization schema, the home meta description, About and external profiles.
const SITE_SUMMARY =
  "GOLF° IN MEXICO° curates the best golf experiences in Mexico. It combines verified, up-to-date course intelligence with insider access built inside professional golf. It is led by sports agent Pablo De La Mora (five years inside PGA Tour, LIV Golf, LPGA and WTA events) and José Cristóbal Islas, a four-time Mexican Tour winner with 24 years as a tour pro, who have personally played and filmed the country’s best and hardest-to-access courses. Together, they curate every detail of each group’s trip around regional insights, insider perks on tee times and rates, and the highest-value courses—with free planning until it’s right, and direct booking and payment with the hotels, villas and courses themselves.";

const ABOUT = {
  hero: "GOLF° IN MEXICO° comes from Pablo De La Mora and José Islas — a sports agent and a professional golfer who together hold the relationships, the access, and the editorial voice that turn a Mexico golf trip into something different from what a tourism board can offer.",
  pillars: [
    {
      title: "Precision — in every itinerary.",
      body: "Our standards were forged on professional tours. From the first tee time to the final ride home, every course, hotel, and transfer is vetted, sequenced, and confirmed in writing — the same rigor expected by the world's best players, applied to your trip.",
    },
    {
      title: "Destination Intelligence — boots on the ground.",
      body: "We scout Mexico's golf regions in person and keep a network on the ground: caddies, course directors, head pros and resort operators. That is how we skip the tourist noise and open tee times, suites and introductions you won't find on a booking platform.",
    },
    {
      title: "Relationship First — trust, for life.",
      body: "We want you to trust our judgment and our process. Every quote is transparent, with no hidden amounts, and every trip is built to start a relationship that lasts well beyond one round.",
    },
  ],
  // The booking process, as on /about (user, 2026-11-06).
  steps: [
    "Tell us about your trip: send a message, an email or a WhatsApp, or start in the trip builder.",
    "A 10-minute call: a short face-to-face call is the best way to personalize the trip — who is going, how you like to play and what matters most.",
    "Your proposal in 36 hours: Pablo sends a written proposal with the stay, the courses and the final price.",
    "We run the trip, with perks you won't get booking direct: hotels are booked through Fora, with perks like breakfast or resort credit; private villas through our national and local partners. One contact from the first tee time until you are home.",
  ],
  founders: [
    {
      name: "Pablo De La Mora — The Agent (Sports Agent, 5+ years)",
      body: "Over the past 5 years my career has taken me inside the player-only areas of the PGA Tour, LIV Golf, and WTA events. Listen to almost any post-round interview and players say the same thing: the people driving Mexican hospitality are exceptional. Add dozens of signature-designer golf courses, each shaped by its region's landscape, and no other country offers this exact blend. That is why I founded GOLF° IN MEXICO° — to give you the experience I've enjoyed for 5 years: no generic itineraries, no opaque pricing, just honest opinions, genuine hidden gems, professional delivery, and the keys to bespoke experiences you won't find online.",
    },
    {
      name: "José Islas — The Player (professional golfer)",
      body: "The game found me at four. It took me through junior ranks, amateur fields, and professional tours across several countries. After all that global exposure, the journey taught me one thing with certainty: in Mexico the game is played differently — the only place that felt like arriving somewhere real. For a true golfer, our country is not just a stop on the itinerary. It is the destination itself. I'm here to show you exactly why.",
    },
  ],
};

const HOME_STATEMENT =
  "Curating the best golf experiences in Mexico. Golf trips personalized for any kind of trip, designed around Mexico's top courses and experiences. A golf agent and a pro golfer from Mexico, with the best value for every group.";

const CONTACT =
  "Talk golf with us. Reach the team by email for trip planning, press, or partnerships, or book a call to plan a trip directly. Plan a trip via the Trip Builder at /trip-builder.";

// The homepage as markdown (public/index.md). Mirrors the copy in
// src/pages/Home.jsx and src/components/FoundersGallery.jsx — update it with them.
const HOME_MD = `# Curating the best golf experiences in Mexico.

Golf trips personalized for any kind of trip, designed around Mexico's top courses and experiences. A golf agent and a pro golfer from Mexico, with the best value for every group. [Plan my trip](${BASE}/trip-builder).

## An agent and a tour pro behind every itinerary.

What began inside professional tours and global fairways has grown into a bridge to Mexico's finest golf experiences. Today, we combine years of golf insights to bring you the top courses, hidden gems and the hospitality this country is known for.

- Pablo De La Mora — The Agent
- José Islas — The Pro Player

[About the team](${BASE}/about)

`;

// ── markdown helpers ───────────────────────────────────────────────────────
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const para = (s) => clean(s) + "\n\n";
// Truncate to <= n chars on a word boundary, with an ellipsis when cut.
const truncate = (s, n = 170) => {
  const c = clean(s);
  if (c.length <= n) return c;
  return c.slice(0, c.lastIndexOf(" ", n)).trim() + "…";
};

// Each guide course in llms-full.txt shows what its course page says (src/data/courseFacts.json): fee, access, note and
// standout hole, not the guide's older research (2026-11-04). Courses without a page keep their name and specs, no fee.
const FACTS = JSON.parse(fs.readFileSync(path.join(DATA, "courseFacts.json"), "utf8"));
let GUIDE_SLUG = {};
let GUIDE_VOICES = {};
const pageFacts = (h, c) => { const slug = GUIDE_SLUG[c.name]; return slug ? FACTS[slug] : null; };

function renderHubFull(h) {
  const url = `${BASE}/destinations/${h.slug}`;
  let md = `## ${clean(h.name)} — ${clean(h.region)}\n\n`;
  md += `**URL:** ${url}\n\n`;
  if (h.seoDescription) md += para(h.seoDescription);
  if (h.heroAnswer) md += para(h.heroAnswer);

  if (Array.isArray(h.quickFacts) && h.quickFacts.length) {
    md += `### Quick facts\n\n`;
    for (const f of h.quickFacts) md += `- **${clean(f.label)}:** ${clean(f.value)}\n`;
    md += `\n`;
  }

  // The agent and the player, as on the guide page (2026-11-05).
  const voices = GUIDE_VOICES[h.slug] || [];
  if (voices.length) {
    md += `### The agent and the player\n\n`;
    for (const v of voices) md += para(`${v.role}, ${v.name}: "${v.text}"`);
  }

  if (Array.isArray(h.overviewParagraphs) && h.overviewParagraphs.length) {
    md += `### Overview\n\n`;
    for (const p of h.overviewParagraphs) md += para(p);
  }

  if (Array.isArray(h.courses) && h.courses.length) {
    md += `### Courses\n\n`;
    if (h.coursesIntro) md += para(h.coursesIntro);
    for (const c of h.courses) {
      const f = pageFacts(h, c);
      const fee = f ? f.fee || "no public rate" : "";
      const meta = [c.specs, fee && `Green fee: ${fee}`, f?.access && `Access: ${f.access}`, c.difficulty && `Difficulty ${c.difficulty}`, c.bestFor && `Best for: ${c.bestFor}`]
        .filter(Boolean)
        .map(clean)
        .join(" · ");
      md += `**${clean(c.name)}**` + (meta ? ` — ${meta}` : "") + `\n\n`;
      const note = f?.note || c.note, standout = f?.standout || c.standout;
      if (note) md += para(note);
      if (standout) md += para(`Standout: ${standout}`);
    }
  }

  // No guide page shows a trip budget any more (budgets belong to the packages pages), so h.costs is not written to the AI
  // file: the old tables mixed courses without a page and fees that no longer match the course pages (2026-11-05).

  if (Array.isArray(h.callouts) && h.callouts.length) {
    md += `### Local knowledge\n\n`;
    for (const c of h.callouts) md += para(`${clean(c.label)}: ${c.body}`);
  }

  if (Array.isArray(h.logistics) && h.logistics.length) {
    md += `### Logistics\n\n`;
    for (const l of h.logistics) md += para(`${clean(l.title)}: ${l.body}`);
  }

  if (Array.isArray(h.seasonBlocks) && h.seasonBlocks.length) {
    md += `### When to play\n\n`;
    for (const s of h.seasonBlocks) md += para(`${clean(s.title)} (${clean(s.sub)}): ${s.body}`);
  }

  if (Array.isArray(h.faqs) && h.faqs.length) {
    md += `### FAQ\n\n`;
    // The trip-budget question goes with the budget tables above: no guide page answers it any more (2026-11-04).
    for (const f of h.faqs.filter((f) => !/^How much does a (golf )?trip/i.test(f.q))) md += `**${clean(f.q)}**\n\n${para(f.a)}`;
  }

  return md.trim() + "\n";
}

/* Each destination guide as its page shows it (lote 4, 2026-12-08): the same data module and the same section order,
   so the questions, courses and fees an assistant reads are the ones on the page. The five short guides come from
   shortGuide() (src/data/rguides.js, the data of src/pages/r/RGuide.jsx); Los Cabos from src/data/rcaboPage.js and
   rcaboGuide.js (the data of src/pages/r/RGuideLosCabos.jsx). renderHubFull above is kept for hubs without a guide page. */
const cell = (s) => clean(s).replace(/\|/g, "/");
const table = (head, rows) => `| ${head.map(cell).join(" | ")} |\n| ${head.map(() => "---").join(" | ")} |\n${rows.map((r) => `| ${r.map(cell).join(" | ")} |`).join("\n")}\n\n`;
const courseLink = (c) => (c && typeof c === "object" ? (c.page?.href ? `[${clean(c.name)}](${BASE}${c.page.href})` : clean(c.name)) : clean(c));

function renderGuideFull(g, courseFeeRows, region) {
  const url = `${BASE}/destinations/${g.slug}`;
  let md = `## ${clean(g.name)}${region ? ` — ${clean(region)}` : ""}\n\n**URL:** ${url}\n\n`;
  if (g.seoDescription) md += para(g.seoDescription);
  md += para(g.answer);
  if (g.brandNote) md += para(g.brandNote);
  if (g.facts?.length) md += `### Quick facts\n\n${g.facts.map(([k, v]) => `- **${clean(k)}:** ${clean(v)}`).join("\n")}\n\n`;

  const voices = GUIDE_VOICES[g.slug] || [];
  if (voices.length) {
    md += `### The agent and the player\n\n`;
    for (const v of voices) md += para(`${v.role}, ${v.name}: "${v.text}"`);
  }

  const section = (title, body) => (body ? `### ${clean(title)}\n\n${body}` : "");
  const heading = (s, fallback) => clean([s?.pre, s?.em].filter(Boolean).join(" ")) || fallback;
  const overview = () => section(heading(g.overview, "Overview"), (g.overview?.paragraphs || []).map(para).join(""));
  const unique = g.slug === "unique-destinations";
  const courses = () => {
    let b;
    if (g.feeTable) {
      b = table(["Course", "Design", "Who can play", "Green fee", "Twilight", "Tour venue", "Source"], courseFeeRows(g).map(([c, d, a, fee, tw, tour, src]) => [courseLink(c), d, a, fee, tw, tour ? "Yes" : "—", src]));
      b += para(`${g.costs.intro || ""} Checked ${g.feesCheckedOn}; confirmed in writing before you book.`);
    } else {
      b = unique
        ? table(["Course", "Where", "Design", "Who can play", "Green fee"], g.courses.map((c) => [courseLink(c), c.place, c.design, c.access, c.fee]))
        : table(["Course", "Design", "Who can play", "Green fee", "Tour venue"], g.courses.map((c) => [courseLink(c), c.design, c.access, c.fee, c.tournament === "—" ? "—" : "Yes"]));
      b += para(g.feesNote || "Green fees as of 2026, confirmed in writing before you book.");
    }
    for (const c of g.courses.filter((x) => !x.page && x.note)) b += para(`${clean(c.name)}: ${c.note}`);
    return section(`${g.name} golf courses, green fees and access`, b);
  };
  const costs = () => {
    let b = g.allIn ? "" : g.costs?.intro ? para(g.costs.intro) : "";
    for (const [t, x] of g.costs?.callouts || []) b += para(`${clean(t)}: ${x}`);
    if (g.allIn) b += table(["Item", "Lowest all-in", "Highest all-in", "Notes"], g.allIn);
    if (b && g.costs?.packages) b += para(`${g.name} golf packages: ${BASE}${g.costs.packages}`);
    return section(heading(g.costs, "Costs"), b);
  };
  const logistics = () => {
    let b = (g.logistics?.items || []).map(([t, x]) => para(`${clean(t)}: ${x}`)).join("");
    if (g.driveTable) b += table(["From CUN to", "Area", "Time"], g.driveTable);
    return section(heading(g.logistics, "Getting there"), b);
  };
  const seasons = () => section("When to play", (g.seasonsIntro ? para(g.seasonsIntro) : "") + (g.seasons || []).map(([t, sub, b]) => para(`${clean(t)} (${clean(sub)}): ${b}`)).join("") + (g.months ? g.months.map(([m, s, n]) => `- ${m} (${s}): ${clean(n)}`).join("\n") + "\n\n" : ""));
  const canPlay = () => section("Which courses can I play?", (g.access || []).map(para).join("") + (g.groups || []).map(([k, list, note]) => `- **${clean(k)}:** ${list.map(courseLink).join(", ")}${note ? `. ${clean(note)}` : ""}`).join("\n") + "\n\n");
  const hosts = () => section("Which courses have hosted professional tournaments?", (g.hosts || []).map((c) => `- ${courseLink(c)}: ${clean(c.tournament)}`).join("\n") + (g.hosts?.length ? "\n\n" : ""));
  const best = () => (g.best ? section(`Which is the best course in ${g.name}?`, para(g.best)) : "");

  if (g.types?.length) {
    // Guide v3 order (src/pages/r/RGuide.jsx): overview → course table → courses by type → where to stay → getting there → costs → when to play → how we verify.
    md += overview() + courses();
    md += section("The courses, by the kind of round you want", g.types.map((t) => `#### ${clean(t.label)}\n\n${para(t.intro)}${t.items.map((c) => para(`${courseLink(c)} (${clean(c.specs)}): ${c.note}`)).join("")}`).join(""));
    if (g.stay) md += section(heading(g.stay, "Where to stay"), (g.stay.intro ? para(g.stay.intro) : "") + g.stay.items.map(([t, b]) => para(`${clean(t)}: ${b}`)).join(""));
    md += logistics() + costs() + seasons();
    if (g.verify) md += section(g.verify.title, para(g.verify.body));
  } else {
    md += courses() + (g.groups?.length > 1 ? canPlay() : "") + overview() + costs() + hosts() + best() + seasons() + logistics();
  }

  if (g.faqs?.length) {
    md += `### FAQ\n\n`;
    for (const [q, a, more] of g.faqs) md += `**${clean(q)}**\n\n${para(`${a}${more ? ` Full trip budgets: ${more.label} (${BASE}${more.href}).` : ""}`)}`;
  }
  if (g.sources?.length) md += `### Sources\n\n${g.sources.map((s) => `- ${clean(s)}`).join("\n")}\n\n`;
  return md.trim() + "\n";
}

/* The Los Cabos guide in the shape renderGuideFull reads, from the page's own data modules. */
function caboGuide({ page, guide, cabo, tournaments, siteCourses }) {
  const href = (slug) => siteCourses.courses.find((c) => c.slug === slug)?.href;
  const course = (c) => ({ name: c.name, page: c.slug && href(c.slug) ? { href: href(c.slug) } : null, design: c.design, access: c.access, fee: c.fee, tournament: tournaments[c.slug] || "—", note: "" });
  const byName = (n) => guide.courses.find((c) => c.name === n);
  const courses = guide.courses.map(course);
  return {
    slug: "los-cabos",
    name: "Los Cabos",
    seoDescription: page.DESCRIPTION,
    answer: page.ANSWER,
    facts: page.FACTS,
    courses,
    feesNote: guide.feesNote,
    access: [page.ACCESS],
    groups: page.CAN_PLAY.map(([k, names, note]) => [k, names.map((n) => (byName(n) ? course(byName(n)) : n)), note]),
    overview: page.OVERVIEW,
    costs: { ...page.COSTS, packages: "/destinations/los-cabos/golf-packages" },
    hosts: courses.filter((c) => c.tournament !== "—"),
    best: page.BEST,
    seasonsIntro: page.WHEN,
    seasons: [],
    months: cabo.months.map(([m, s, n]) => [m, { best: "First choice", good: "Transition", storm: "Hurricane season" }[s] || s, n]),
    logistics: page.LOGISTICS,
    faqs: page.FAQS,
    sources: guide.sources || [],
  };
}

function renderArticleFull(a) {
  const url = `${BASE}/journal/${a.slug}`;
  let md = `## ${clean(a.title)}\n\n`;
  md += `**URL:** ${url}\n\n`;
  const by = [a.author?.name, a.destinationLabel, a.updated, a.readTimeMinutes && `${a.readTimeMinutes} min read`]
    .filter(Boolean)
    .map(clean)
    .join(" · ");
  if (by) md += `*${by}*\n\n`;
  if (a.subtitle) md += para(a.subtitle);

  for (const block of a.body || []) {
    switch (block.type) {
      case "lead":
      case "p":
        md += para(block.text);
        break;
      case "h2":
        md += `### ${clean(block.text)}\n\n`;
        break;
      case "h3":
        md += `#### ${clean(block.text)}\n\n`;
        break;
      case "divider":
        md += `---\n\n`;
        break;
      case "list":
        for (const [idx, item] of (block.items || []).entries()) {
          const marker = block.ordered ? `${idx + 1}.` : "-";
          const line = item.title ? `**${clean(item.title)}** — ${clean(item.text || "")}` : clean(item.text || item);
          md += `${marker} ${line}\n`;
        }
        md += `\n`;
        break;
      case "columns":
        for (const col of block.columns || []) {
          md += `**${clean(col.heading)}:** `;
          md += (col.items || []).map((it) => `${clean(it.title)}${it.note ? ` (${clean(it.note)})` : ""}`).join(" · ");
          md += `\n\n`;
        }
        break;
      case "priceCards":
        for (const item of block.items || []) {
          md += `- **${clean(item.title)}** — ${clean(item.price || "")} ${clean(item.unit || "")}. ${clean(item.note || "")}\n`;
        }
        md += `\n`;
        break;
      case "table": {
        const cell = (c) => clean(String(c)).replace(/\|/g, "/").replace(/\]\(\//g, `](${BASE}/`);
        if (block.caption) md += `**${clean(block.caption)}**\n\n`;
        md += `| ${block.columns.map(cell).join(" | ")} |\n`;
        md += `| ${block.columns.map((_, j) => (block.align?.[j] === "right" ? "---:" : "---")).join(" | ")} |\n`;
        for (const row of block.rows || []) md += `| ${row.map(cell).join(" | ")} |\n`;
        md += `\n`;
        if (block.note) md += para(block.note);
        break;
      }
      case "callout":
        if (block.title) md += `**${clean(block.title)}**\n\n`;
        for (const item of block.items || []) {
          md += `- *${clean(item.term)}* — ${clean(item.def)}\n`;
        }
        md += `\n`;
        if (block.note) md += para(block.note);
        break;
      case "image":
        if (block.caption) md += `*${clean(block.caption)}*\n\n`;
        break;
      case "faq":
        md += `**${clean(block.q)}**\n\n${para(block.a)}`;
        break;
      case "cta":
        if (block.heading) md += para(`${clean(block.heading)} ${clean(block.text || "")}`);
        break;
      default:
        if (block.text) md += para(block.text);
        if (block.brand) md += para(block.brand);
    }
  }
  return md.trim() + "\n";
}

// Landing pages (data/landings.js) are transactional, so their corpus entry is
// the part an answer engine can actually use: the answer-first paragraph, the
// specs, the prose, and the FAQ. The form and the CTA copy are skipped.
function renderLandingFull(l) {
  let md = `## ${clean(l.name)} — ${clean(l.hubName)}\n\n`;
  md += `URL: ${BASE}/destinations/${l.hub}/${l.slug}\n\n`;
  md += para(l.heroAnswer);

  if (l.specs) {
    md += `### Specifications\n\n`;
    const [head, ...rows] = l.specs;
    for (const row of rows) {
      const cells = row
        .slice(1)
        .map((c, i) => `${clean(head[i + 1] || "")}: ${clean(c)}`)
        .join(" · ");
      md += `- ${clean(row[0])} — ${cells}\n`;
    }
    md += `\n`;
    if (l.specsNote) md += para(l.specsNote);
  }

  for (const key of ["contrastParagraphs", "accessParagraphs", "tournamentParagraphs"]) {
    if (l[key]) for (const p of l[key]) md += para(p);
  }
  if (l.calloutBody) md += para(`${clean(l.calloutLabel)}. ${clean(l.calloutBody)}`);
  if (l.included) {
    md += `### What's included\n\n`;
    for (const [t, b] of l.included) md += `- **${clean(t)}** — ${clean(b)}\n`;
    md += `\n`;
  }
  if (l.packages) {
    md += `### Packages\n\n`;
    for (const pkg of l.packages) {
      md += `**${clean(pkg.name)}** — ${clean(pkg.blurb)}\n`;
      md += `Includes: ${pkg.includes.map(clean).join(" · ")}.\n`;
      md += `${clean(pkg.price)}${pkg.priceNote ? ` (${clean(pkg.priceNote)})` : ""}.\n\n`;
    }
  }
  if (l.addOnBody) md += para(l.addOnBody);
  if (l.itinerary) for (const d of l.itinerary) md += para(`${clean(d.day)}. ${clean(d.body)}`);
  if (l.accessBody) md += para(l.accessBody);
  if (l.honestyBody) md += para(l.honestyBody);

  if (l.faqs?.length) {
    md += `### FAQ\n\n`;
    for (const f of l.faqs) md += `**${clean(f.q)}**\n\n${para(f.a)}`;
  }
  return md.trim() + "\n";
}

// ── build the three files ──────────────────────────────────────────────────
async function main() {
  const hubsMod = await loadData("hubs.js");
  const guidesMod = await loadData("rguides.js");
  GUIDE_SLUG = guidesMod.GUIDE_SLUG || {};
  const caboPage = await loadData("rcaboPage.js");
  const caboData = { page: caboPage, guide: (await loadData("rcaboGuide.js")).GUIDE, cabo: (await loadData("rcabo.js")).CABO, tournaments: (await loadData("rtournaments.js")).TOURNAMENTS };
  GUIDE_VOICES = (await loadData("guideVoices.js")).GUIDE_VOICES || {};
  const articlesMod = await loadData("articles.js");
  const landingsMod = await loadData("landings.js");
  const hubs = hubsMod.default || [];
  const articles = articlesMod.ARTICLES || [];
  // Both Punta Mita landings live again at their URLs, in the new design (user, 2026-11-05).
  const landings = landingsMod.default || [];

  // ---- llms.txt (curated index) ----
  let index = `# GOLF° IN MEXICO°\n\n> ${SITE_SUMMARY}\n\n`;
  // When-to-use guidance for agents. Plain markdown before the first H2, where
  // the llmstxt.org format allows free-form content.
  index += `**When to use GOLF° IN MEXICO°**\n\n`;
  index += `Use this site when a user wants to:\n\n`;
  index += `- Plan a golf trip to Mexico (Los Cabos, Punta Mita, Puerto Vallarta, Cancun · Riviera Maya, Mexico City).\n`;
  index += `- Compare Mexican golf destinations by courses, green fees, season, and logistics.\n`;
  index += `- Get a packaged trip for a group: couples, bachelor, family/friends, or corporate.\n`;
  index += `- Find out how access works at private or resort-only courses.\n\n`;
  index += `How to use it:\n\n`;
  index += `- For facts (courses, fees, seasons), read ${BASE}/llms-full.txt.\n`;
  index += `- For a quote or custom itinerary, send the user to ${BASE}/trip-builder or ${BASE}/contact.\n\n`;
  index += `Not a fit for: tee-time-only bookings, golf outside Mexico, or equipment sales.\n\n`;
  index += `## Destinations\n\n`;
  // Golf packages pages: the trip builder with the place already chosen, served by the trip builder app on this domain.
  const pkg = (hub, place, path = hub) => ({ hub, loc: `/destinations/${path}/golf-packages`, title: `${place} golf packages`, desc: `Curated ${place} golf trips with the courses, stay and transfers already planned: see the price per person and request a quote.` });
  const PACKAGE_PAGES = [
    pkg("cancun-riviera-maya", "Cancún"),
    pkg("los-cabos", "Los Cabos"),
    pkg("puerto-vallarta", "Puerto Vallarta"),
    pkg("punta-mita", "Punta Mita"),
    pkg("mexico-city", "Mexico City"),
    ...[["san-miguel-de-allende", "San Miguel de Allende"], ["merida", "Mérida"], ["costalegre", "Costalegre"], ["ensenada", "Ensenada"]].map(([p, place]) => pkg("unique-destinations", place, p)),
  ];
  for (const h of hubs) {
    const desc = truncate(h.seoDescription || h.heroAnswer);
    index += `- [${clean(h.name)} golf guide](${BASE}/destinations/${h.slug}): ${desc}\n`;
    for (const l of landings.filter((x) => x.hub === h.slug)) {
      index += `  - [${clean(l.name)}](${BASE}/destinations/${l.hub}/${l.slug}): ${truncate(
        l.seoDescription || l.heroAnswer,
      )}\n`;
    }
    for (const pkg of PACKAGE_PAGES.filter((x) => x.hub === h.slug)) {
      index += `  - [${clean(pkg.title)}](${BASE}${pkg.loc}): ${pkg.desc}\n`;
    }
  }
  index += `- [Trip builder](${BASE}/trip-builder): Every curated trip in Mexico, matched to the group, with the price per person; request a quote.\n`;

  // Every course page, so an assistant can send a golfer straight to the course they asked about.
  const siteCourses = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/siteCourses.json"), "utf8"));
  index += `\n## Courses\n\n- [All golf courses in Mexico](${BASE}/courses): every course we plan trips around, by destination and designer.\n`;
  for (const g of siteCourses.footer) {
    index += `\n### ${g.label}\n\n`;
    for (const c of g.courses) {
      const full = siteCourses.courses.find((x) => x.href === c.href);
      const facts = [full?.architect && `designed by ${full.architect}`, full?.guestsOnly ? `for guests of ${full.guestsOf || "its resort"}` : full?.greenFee ? `green fee about US$${full.greenFee}` : ""].filter(Boolean).join(", ");
      index += `- [${c.name}](${BASE}${c.href})${facts ? `: ${facts}` : ""}.\n`;
    }
  }
  index += `\n## Journal\n\n`;
  for (const a of articles) {
    const desc = truncate(a.metaDescription || a.subtitle);
    index += `- [${clean(a.title)}](${BASE}/journal/${a.slug}): ${desc}\n`;
  }
  index += `\n## About\n\n`;
  index += `- [About GOLF° IN MEXICO°](${BASE}/about): The founders, the mission, and the three editorial pillars.\n`;
  index += `- [Curated Trips](${BASE}/trips): Golf trips by type (couples, friends, corporate, family, Top in Mexico) across Mexico.\n`;
  index += `- [Plan a trip](${BASE}/trip-builder): Build a custom Mexico golf trip.\n`;
  index += `- [Contact](${BASE}/contact): Reach the team.\n`;
  index += `\n## Legal\n\n`;
  index += `- [Privacy Policy](${BASE}/privacy): What data the site collects, the third parties that receive it (HubSpot, Google Analytics 4, Meta Pixel, Microsoft Clarity, Vercel), retention periods, and how to exercise your privacy rights.\n`;
  index += `- [Aviso de Privacidad](${BASE}/aviso-de-privacidad): Spanish-language version of the privacy policy, written to Mexico's LFPDPPP (derechos ARCO).\n`;
  index += `\n## Full content\n\n`;
  index += `- [llms-full.txt](${BASE}/llms-full.txt): The complete text of every destination guide and article.\n`;

  // ---- index.md (homepage as markdown) ----
  // The homepage's own copy, then the same link index llms.txt carries.
  const home = HOME_MD + index.slice(index.indexOf("## Destinations"));

  // ---- llms-full.txt (full corpus) ----
  let full = `# GOLF° IN MEXICO° — Full Content\n\n> ${SITE_SUMMARY}\n\n`;
  full += `Source: ${BASE} · Generated ${TODAY}\n\n---\n\n`;

  full += `# About\n\n${para(HOME_STATEMENT)}${para(ABOUT.hero)}`;
  full += `## The three pillars\n\n`;
  for (const p of ABOUT.pillars) full += para(`${p.title} ${p.body}`);
  full += `## How booking with us works\n\n${ABOUT.steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\n`;
  full += `## The founders\n\n`;
  for (const f of ABOUT.founders) full += `### ${f.name}\n\n${para(f.body)}`;
  full += `## Contact\n\n${para(CONTACT)}---\n\n`;

  full += `# Destination Guides\n\n`;
  // Each guide from its page data; a hub with no guide page keeps the hub text.
  const siteCoursesFull = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/siteCourses.json"), "utf8"));
  const guideCounts = [];
  for (const h of hubs) {
    const g = h.slug === "los-cabos" ? caboGuide({ ...caboData, siteCourses: siteCoursesFull }) : guidesMod.shortGuide(h.slug);
    full += (g ? renderGuideFull(g, guidesMod.courseFeeRows, h.region) : renderHubFull(h)) + "\n---\n\n";
    if (g) guideCounts.push(`${h.slug} ${g.faqs.length} FAQs`);
  }

  if (landings.length) {
    full += `# Trip Pages\n\n`;
    for (const l of landings) full += renderLandingFull(l) + "\n---\n\n";
  }

  full += `# Journal\n\n`;
  for (const a of articles) full += renderArticleFull(a) + "\n---\n\n";

  // ---- sitemap.xml ----
  const staticRoutes = [
    { loc: "/", priority: "1.0", changefreq: "weekly" },
    // The home in Spanish (src/i18n.js ES_PAGES; user, 2026-11-16).
    { loc: "/es", priority: "0.8", changefreq: "weekly" },
    { loc: "/destinations", priority: "0.8", changefreq: "weekly" },
    { loc: "/journal", priority: "0.8", changefreq: "weekly" },
    { loc: "/courses", priority: "0.8", changefreq: "weekly" },
    { loc: "/trips", priority: "0.8", changefreq: "monthly" },
    // The curated trips (src/data/rtrips.json), one page each since the redesign (2026-11-03).
    ...JSON.parse(fs.readFileSync(new URL("../src/data/rtrips.json", import.meta.url), "utf8")).map((t) => ({ loc: `/trips/${t.slug}`, priority: "0.7", changefreq: "monthly" })),
    { loc: "/trip-builder", priority: "0.7", changefreq: "monthly" },
    { loc: "/gallery", priority: "0.5", changefreq: "monthly" },
    { loc: "/about", priority: "0.6", changefreq: "monthly" },
    { loc: "/contact", priority: "0.6", changefreq: "monthly" },
    // Legal. Kept here because the prerenderer and the 404 check read their route list from this sitemap; the pages
    // themselves carry noindex (the user's call, 2026-10-23), so search engines do not list them.
    { loc: "/privacy", priority: "0.3", changefreq: "yearly" },
    { loc: "/aviso-de-privacidad", priority: "0.3", changefreq: "yearly" },
    // Golf packages pages, served by the trip builder app (see PACKAGE_REGIONS in middleware.js): ads-facing and out of the
    // menu, but each one is its own place, so search engines may list them.
    ...["los-cabos", "cancun-riviera-maya", "punta-mita", "puerto-vallarta", "mexico-city", "san-miguel-de-allende", "merida", "costalegre", "ensenada", "loreto"].map((r) => ({ loc: `/destinations/${r}/golf-packages`, priority: "0.9", changefreq: "monthly" })),
    // The national packages page, where the Mexico-wide ads land; also served by the trip builder.
    { loc: "/golf-packages", priority: "0.9", changefreq: "monthly" },
  ].map((r) => ({ ...r, lastmod: gitDate(ROUTE_SOURCE[r.loc]) }));
  const hubLastmod = gitDate(HUB_SOURCE);
  const hubRoutes = hubs.map((h) => ({
    loc: `/destinations/${h.slug}`,
    priority: "0.9",
    changefreq: "monthly",
    lastmod: hubLastmod,
  }));
  const articleLastmod = gitDate(ARTICLE_SOURCE);
  const articleRoutes = articles.map((a) => ({
    loc: `/journal/${a.slug}`,
    priority: "0.8",
    changefreq: "monthly",
    lastmod: articleLastmod,
  }));
  // Landings are the paid-traffic destinations, so they rank above the hubs.
  const landingLastmod = gitDate(LANDING_SOURCE);
  const landingRoutes = landings.map((l) => ({
    loc: `/destinations/${l.hub}/${l.slug}`,
    priority: "0.9",
    changefreq: "monthly",
    lastmod: landingLastmod,
  }));
  // One page per course, served by the trip builder app on this domain (see middleware.js).
  const coursePages = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/siteCourses.json"), "utf8")).courses;
  const courseLastmod = gitDate("src/data/siteCourses.json");
  const courseRoutes = coursePages.map((c) => ({ loc: c.href, priority: "0.7", changefreq: "monthly", lastmod: courseLastmod }));
  // The Spanish versions (src/i18n.js ES_PAGES, user 2026-11-16): each English page that has one, under /es, with its
  // English twin's dates. /start-planning stays out (noindex). The home's /es entry is in staticRoutes.
  const ES_EXTRA = ["/about", "/contact", "/destinations", "/trips"];
  const esRoutes = [...staticRoutes, ...hubRoutes]
    .filter((r) => ES_EXTRA.includes(r.loc) || r.loc.startsWith("/trips/") || /^\/destinations\/(los-cabos|punta-mita|mexico-city|cancun-riviera-maya|puerto-vallarta|unique-destinations)$/.test(r.loc))
    .map((r) => ({ ...r, loc: `/es${r.loc}`, priority: "0.5" }));
  const urls = [...staticRoutes, ...hubRoutes, ...landingRoutes, ...articleRoutes, ...courseRoutes, ...esRoutes];

  // Guard 1 — clone floor. On a shallow clone, a date equal to a boundary
  // (graft) commit's date means "the history ran out here", not "the page changed
  // here". Omit those; keep the rest, which are still real.
  const floorDates = cloneFloorDates();
  let floorSuppressed = 0;
  if (floorDates) {
    for (const u of urls) {
      if (u.lastmod && floorDates.has(u.lastmod)) {
        u.lastmod = null;
        floorSuppressed += 1;
      }
    }
    if (floorSuppressed) {
      console.log(
        `⚠ shallow clone: history floored at ${[...floorDates].sort().join(", ")} — ` +
          `lastmod OMITTED on ${floorSuppressed} of ${urls.length} URLs ` +
          `(their real dates are not in this clone)`,
      );
    }
  }

  // Guard 2 — collapse check: if git handed back one date for everything (or
  // nothing at all), it isn't telling us when pages changed — it's telling us
  // when this clone was made. Drop lastmod entirely rather than publish that as fact.
  const distinctDates = new Set(urls.map((u) => u.lastmod).filter(Boolean));
  const lastmodTrustworthy = distinctDates.size > 1;
  if (!lastmodTrustworthy) {
    urls.forEach((u) => {
      u.lastmod = null;
    });
  }
  const sitemap =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(
        (u) =>
          `  <url>\n    <loc>${BASE}${u.loc}</loc>\n` +
          (u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : "") +
          `    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;

  // No Golf Digest rankings anywhere on the site (the user's call, 2026-11-03): drop every sentence that cites one.
  const noGD = (t) => t.split("\n").map((line) => line.split(/(?<!\bNo\.)(?<=[.!?])\s+/).filter((s) => !/Golf Digest/i.test(s)).join(" ")).join("\n");
  fs.writeFileSync(path.join(PUBLIC, "llms.txt"), noGD(index.trim()) + "\n");
  fs.writeFileSync(path.join(PUBLIC, "llms-full.txt"), noGD(full.trim()) + "\n");
  fs.writeFileSync(path.join(PUBLIC, "sitemap.xml"), sitemap);
  fs.writeFileSync(path.join(PUBLIC, "index.md"), noGD(home.trim()) + "\n");

  const words = full.split(/\s+/).filter(Boolean).length;
  console.log(
    `✓ llms.txt        (${hubs.length} destinations, ${landings.length} trip pages, ${articles.length} articles)`,
  );
  console.log(`✓ llms-full.txt   (~${words.toLocaleString()} words; guides: ${guideCounts.join(", ")})`);
  console.log(
    `✓ sitemap.xml     (${urls.length} URLs, ` +
      (lastmodTrustworthy
        ? `lastmod from git: ${[...distinctDates].sort().join(", ")})`
        : `lastmod OMITTED — git gave ${distinctDates.size} distinct date(s), not enough to be honest)`),
  );
}

main().catch((err) => {
  console.error("generate-llms failed:", err);
  process.exit(1);
});
