/**
 * Cabo del Sol's green fee on the course pages (user, 2026-12-25: "$284 plus tax", the Four Seasons rate).
 *
 * The course pages come from the trip builder app, which still says $385. Until that app is changed, middleware.js
 * passes the two pages that show the fee through here. Delete this file and its use in middleware.js once the trip
 * builder has the new fee; if the old wording is gone, nothing here matches and the page goes out untouched.
 *
 * A page carries its text twice: in the HTML and in the data React reads to take the page over ("flight" data). Both have
 * to change together, or React puts the old text back.
 */
export const FEE_PATHS = new Set(["/destinations/los-cabos/courses/cabo-del-sol-golf-course", "/courses"]);

const GAP = "(?:<!-- -->)?"; // React's marker between a fixed text and a value
const APOS = "(?:'|’|&#x27;|&#39;)";
const FEE = `\\$${GAP}385${GAP}`;

const COURSE_TEXT = [
  [new RegExp(`The club${APOS}s published green fee is ${FEE} per player in high season, as of ${GAP}October 2026${GAP}\\.`, "g"), "The green fee is $284 plus 16% tax per player, the Four Seasons rate for January to June 2027, checked in December 2026."],
  [new RegExp(`The published green fee is ${FEE} per player in high season\\.`, "g"), "The green fee is $284 plus 16% tax per player, the Four Seasons rate for January to June 2027."],
  [new RegExp(`${FEE} per player: the club${APOS}s published rate in high season, as of ${GAP}October 2026${GAP}\\.`, "g"), "$284 plus 16% tax per player: the Four Seasons rate for January to June 2027, checked in December 2026."],
  [/\$(?:<!-- -->)?385\b/g, "$284 + tax"],
];
const LIST_TEXT = [[/\$(<!-- -->)?385\b/g, (_, gap = "") => `$${gap}284`]];
const NUMBERS = [/("(?:greenFee|price|lowPrice|highPrice)":"?)385\b/g, (_, key) => `${key}284`];

export const replaceFee = (text, path) =>
  [...(path === "/courses" ? LIST_TEXT : COURSE_TEXT), NUMBERS].reduce((t, [from, to]) => t.replace(from, to), text);

/** Flight data: one row per line, except text rows ("id:T<byte length in hex>,<text>"), whose length has to follow the change. */
export const replaceInFlight = (flight, path) => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const bytes = enc.encode(flight);
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    let colon = i;
    while (colon < bytes.length && bytes[colon] !== 58 && bytes[colon] !== 10) colon++;
    if (bytes[colon] === 58 && bytes[colon + 1] === 84) {
      let comma = colon + 2;
      while (comma < bytes.length && bytes[comma] !== 44) comma++;
      const length = parseInt(dec.decode(bytes.subarray(colon + 2, comma)), 16);
      const end = comma + 1 + length;
      if (!Number.isInteger(length) || end > bytes.length) throw new Error("flight text row not understood");
      const text = replaceFee(dec.decode(bytes.subarray(comma + 1, end)), path);
      out += `${dec.decode(bytes.subarray(i, colon))}:T${enc.encode(text).length.toString(16)},${text}`;
      i = end;
    } else {
      let end = bytes.indexOf(10, i);
      end = end === -1 ? bytes.length : end + 1;
      out += replaceFee(dec.decode(bytes.subarray(i, end)), path);
      i = end;
    }
  }
  return out;
};

const PUSH = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
const scriptString = (s) => JSON.stringify(s).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** The whole HTML page: the flight data is read as one piece and goes out in its first script. */
export const replaceInHtml = (html, path) => {
  const flight = [...html.matchAll(PUSH)].map((m) => JSON.parse(m[1])).join("");
  const data = scriptString(replaceInFlight(flight, path));
  let n = 0;
  const parts = [];
  let at = 0;
  for (const m of html.matchAll(PUSH)) {
    parts.push(replaceFee(html.slice(at, m.index), path), `self.__next_f.push([1,${n++ === 0 ? data : '""'}])`);
    at = m.index + m[0].length;
  }
  parts.push(replaceFee(html.slice(at), path));
  return parts.join("");
};

// What Next needs to answer a click inside the trip builder with data instead of a page.
const PASS_ON = ["accept", "accept-language", "cookie", "user-agent", "rsc", "next-router-state-tree", "next-router-prefetch", "next-router-segment-prefetch", "next-url"];
const DROP = ["content-encoding", "content-length", "transfer-encoding", "connection", "etag", "age", "x-vercel-cache", "x-vercel-id", "server", "date"];

/** The trip builder's page with the new fee, or null when it should go out the usual way. */
export const withNewFee = async (request, target, path, fetcher = fetch) => {
  try {
    const headers = {};
    PASS_ON.forEach((h) => {
      const v = request.headers.get(h);
      if (v) headers[h] = v;
    });
    const res = await fetcher(target, { headers, redirect: "manual" });
    const type = res.headers.get("content-type") || "";
    if (res.status !== 200) return null;
    const change = type.includes("text/html") ? replaceInHtml : type.includes("text/x-component") ? replaceInFlight : null;
    if (!change) return null;
    const body = change(await res.text(), path);
    const out = new Headers(res.headers);
    DROP.forEach((h) => out.delete(h));
    return new Response(body, { status: 200, headers: out });
  } catch {
    return null; // never let this layer break a page
  }
};
