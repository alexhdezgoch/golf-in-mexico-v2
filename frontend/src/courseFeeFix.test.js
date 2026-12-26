import { TextDecoder, TextEncoder } from "util";

global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;
const { replaceFee, replaceInFlight, replaceInHtml, withNewFee } = require("../courseFeeFix");

const PAGE = "/destinations/los-cabos/courses/cabo-del-sol-golf-course";
const size = (text) => Buffer.byteLength(text).toString(16);

describe("Cabo del Sol's fee", () => {
  it("rewrites each sentence of the course page", () => {
    expect(replaceFee("7,008 yards. The published green fee is $385 per player in high season. Visiting golfers can play it.", PAGE)).toBe(
      "7,008 yards. The green fee is $284 plus 16% tax per player, the Four Seasons rate for January to June 2027. Visiting golfers can play it.",
    );
    ["'", "’", "&#x27;"].forEach((a) => {
      expect(replaceFee("$385 per player: the club" + a + "s published rate in high season, as of October 2026. Set by the club", PAGE)).toBe(
        "$284 plus 16% tax per player: the Four Seasons rate for January to June 2027, checked in December 2026. Set by the club",
      );
      expect(replaceFee("The club" + a + "s published green fee is $385 per player in high season, as of October 2026. It is", PAGE)).toBe(
        "The green fee is $284 plus 16% tax per player, the Four Seasons rate for January to June 2027, checked in December 2026. It is",
      );
    });
    expect(replaceFee("<dd>$385</dd>", PAGE)).toBe("<dd>$284 + tax</dd>");
    expect(replaceFee('"children":"$$385"', PAGE)).toBe('"children":"$$284 + tax"');
  });

  it("changes only that fee in the list of courses", () => {
    expect(replaceFee("Tom Weiskopf · $<!-- -->385 green fee, $388 green fee, $1,385", "/courses")).toBe(
      "Tom Weiskopf · $<!-- -->284 green fee, $388 green fee, $1,385",
    );
    expect(replaceFee('{"greenFee":385},{"greenFee":3850}', "/courses")).toBe('{"greenFee":284},{"greenFee":3850}');
  });

  it("keeps the byte length of text rows right", () => {
    const before = "Año: $385\nend";
    const after = "Año: $284 + tax\nend";
    const flight = (text, fee) => "a:T" + size(text) + "," + text + 'b:["$","p",null,{"children":"$$' + fee + '"}]\n';
    expect(replaceInFlight(flight(before, "385"), PAGE)).toBe(flight(after, "284 + tax"));
    expect(() => replaceInFlight("a:Tff,short", PAGE)).toThrow();
  });

  it("changes the HTML and its data together, even when the data is cut mid-word", () => {
    const start = "<script>(self.__next_f=self.__next_f||[]).push([0])</script>";
    const push = (json) => "<script>self.__next_f.push([1," + json + "])</script>";
    const html = "<dd>$385</dd>" + start + push('"0:{\\"a\\":\\"$$3"') + push('"85\\u003c/b>\\"}\\n"') + "</body>";
    const want = "<dd>$284 + tax</dd>" + start + push('"0:{\\"a\\":\\"$$284 + tax\\u003c/b>\\"}\\n"') + push('""') + "</body>";
    expect(replaceInHtml(html, PAGE)).toBe(want);
  });

  it("steps aside when the trip builder doesn't answer with a page", async () => {
    const request = { headers: { get: () => null } };
    const answer = (status, type) => async () => ({ status, headers: { get: () => type }, text: async () => "" });
    const down = async () => {
      throw new Error("down");
    };
    expect(await withNewFee(request, "x", PAGE, answer(500, "text/html"))).toBe(null);
    expect(await withNewFee(request, "x", PAGE, answer(200, "image/png"))).toBe(null);
    expect(await withNewFee(request, "x", PAGE, down)).toBe(null);
  });
});
