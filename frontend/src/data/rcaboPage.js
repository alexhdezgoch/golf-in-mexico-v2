import { GUIDE } from "./rcaboGuide";
import { noGD } from "./rtournaments";

/* The English words of the Los Cabos guide page (src/pages/r/RGuideLosCabos.jsx), in a data module so llms-full.txt
   (scripts/generate-llms.mjs) writes the same answer, courses and questions the page shows (lote 4, 2026-12-08). */

const faq = (start) => GUIDE.faqs.find(([q]) => q.startsWith(start));

export const ANSWER = "Los Cabos has 18 active championship golf courses — with 5 more under construction — along a dramatic 20-mile stretch where the Sonoran Desert meets the Sea of Cortez. Green fees range from $260 to $700 USD per round depending on course and season, with October through May delivering peak conditions.";

export const DESCRIPTION = "Tiger Woods's El Cardonal and the dunes at Diamante, Nicklaus on the cliffs at Quivira: 18 Los Cabos courses, and which open to visitors or need a room key.";

export const FACTS = [["Courses", "18 active · 5 under construction"], ["Green fees", "$260 – $700 per round"], ["Best months", "October – May"]];

export const CAN_PLAY = [
  ["Open to visitors", ["Solmar Golf Links", "Cabo del Sol Course", "Puerto Los Cabos", "Club Campestre San José", "Oleada Golf Links"], "Oleada: subject to outside-player availability. Cabo Real: closed for renovation (expected to reopen in late 2027 as a members-only club)."],
  ["Hotel guests", ["Quivira", "Twin Dolphin", "Chileno Bay", "Diamante Dunes", "El Cardonal", "Palmilla"], "Quivira: Pueblo Bonito Oceanfront. Twin Dolphin: Montage Los Cabos. Chileno Bay: Auberge Chileno Bay. Diamante: guests and members. Palmilla: members and registered One&Only guests, on the Arroyo nine, the only nine open during the renovation."],
  ["Members only", ["Cove Club", "El Dorado"], "Members and member-sponsored guests."],
];

export const BEST = noGD(faq("Which is the best course")[1]);
export const ACCESS = "Private access here works on two routes: stay at the right hotel, or know the right member. The fastest way in is to book the matching resort.";
export const WHEN = faq("What is the best time")[1];

export const FAQS = [
  ["Which golf courses in Los Cabos can I play?", `${ACCESS} Open to visitors: Solmar, Cabo del Sol Course, Puerto Los Cabos, Club Campestre and Oleada (subject to availability); Cabo Real is closed for renovation (expected to reopen in late 2027 as a members-only club). Hotel guests: Quivira, Twin Dolphin, Chileno Bay, Diamante Dunes, El Cardonal and Palmilla, where members and registered One&Only guests play the Arroyo nine, the only nine open during the renovation. Members only: Cove Club and El Dorado.`],
  ["Which is the best course in Los Cabos?", BEST],
  faq("What is the best time"),
  ["How much does a round of golf cost near luxury resorts in Los Cabos?", "Green fees range from $260 at Club Campestre San José to $700 at Twin Dolphin, caddie included. Quivira publishes $360–$465 from October to May and $306–$395 from June to September, with cart, practice facility and food included. Green fees as of 2026, confirmed in writing before you book."],
  faq("How do I get access"),
  faq("Do I need to bring"),
  ["How do I get to the golf courses?", GUIDE.logistics[1][1]],
  faq("Do I need to tip"),
  faq("Is it safe"),
  // Guide-level questions production ranked with, back on 2026-11-05 (course-specific ones stay on the course pages).
  faq("Are the courses walkable"),
  [faq("Why do so many golfers choose")[0], noGD(faq("Why do so many golfers choose")[1]).replace(/^Four of Mexico's top 10 courses\. /, "")],
  [faq("What are the best golf courses in Cabo San Lucas")[0], noGD(faq("What are the best golf courses in Cabo San Lucas")[1])],
  ["How much does a golf trip to Los Cabos cost?", "The main variables are hotel choice and course selection. Green fees range from $260 at Club Campestre San José to $700 at Twin Dolphin, caddie included. Green fees as of 2026, confirmed in writing before you book.", { href: "/destinations/los-cabos/golf-packages", label: "Los Cabos golf packages" }],
];

// The production guide's overview, what moves the price and Getting there (2026-11-05), from rcaboGuide.js.
export const OVERVIEW = { label: "The corridor", pre: "Los Cabos golf —", em: "what you need to understand first.", paragraphs: GUIDE.overview.map((p) => noGD(p)) };
export const COSTS = { label: "The math", pre: "In Los Cabos,", em: "the base camp sets the price.", callouts: [["The luxury variable", GUIDE.luxury], ["The twilight advantage", GUIDE.twilight]] };
export const LOGISTICS = { label: "On the ground", pre: "Getting there", em: "and between courses.", items: GUIDE.logistics };
