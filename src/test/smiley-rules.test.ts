import { describe, expect, it } from "vitest";
import { categoryCounts, smileySchema, splitSmileys, type Smiley } from "@/lib/smiley-rules";

const image = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";
const laugh: Smiley = { id: "one", code: ".g14.", category: "Gülmek", image_url: image };
describe("smaylik kodları", () => {
  it("recognizes .g14. in chat and personal message text", () => {
    expect(splitSmileys("Salam .g14. .g14.", [laugh])).toEqual([{ text: "Salam " }, { text: ".g14.", smiley: laugh }, { text: " " }, { text: ".g14.", smiley: laugh }]);
  });
  it("supports administrator-chosen literal codes without regex interpretation", () => {
    const custom = { ...laugh, code: "[gül]+" };
    expect(splitSmileys("[gül]+ .g14.", [custom])).toEqual([{ text: "[gül]+", smiley: custom }, { text: " .g14." }]);
  });
  it("prefers the longer of overlapping codes", () => {
    const short = { ...laugh, code: ".g" };
    expect(splitSmileys(".g14.", [short, laugh])).toEqual([{ text: ".g14.", smiley: laugh }]);
  });
  it("keeps unknown codes and HTML as plain text", () => {
    expect(splitSmileys("<script> .unknown.", [laugh])).toEqual([{ text: "<script> .unknown." }]);
  });
  it("reuses a large catalog without re-reading every code for each message", () => {
    let reads = 0;
    const catalog = Array.from({ length: 2000 }, (_, i): Smiley => ({ ...laugh, id: `${i}`, get code() { reads++; return `.g${i}.`; } }));
    expect(splitSmileys("Salam .g1999.", catalog).at(-1)?.smiley?.id).toBe("1999");
    reads = 0;
    expect(splitSmileys(".g1999. .g14.", catalog).filter(p => p.smiley)).toHaveLength(2);
    expect(reads).toBeLessThan(20);
  });
  it("uses the refreshed catalog rather than retaining an old image", () => {
    const old = [laugh];
    const replacement = { ...laugh, image_url: "data:image/png;base64,AAAA" };
    expect(splitSmileys(".g14.", old)[0]?.smiley).toBe(laugh);
    expect(splitSmileys(".g14.", [replacement])[0]?.smiley).toBe(replacement);
  });
  it("counts uploads within their selected category", () => {
    expect(categoryCounts([laugh, { ...laugh, id: "two", code: ".hihi." }]).find(c => c.name === "Gülmek")?.count).toBe(2);
  });
  it("accepts the user's .g14. naming and rejects non-image uploads", () => {
    expect(smileySchema.safeParse({ code: ".g14.", category: "Gülmek", image_url: image }).success).toBe(true);
    expect(smileySchema.safeParse({ code: ".g14.", category: "Gülmek", image_url: "data:text/html;base64,AAAA" }).success).toBe(false);
  });
});