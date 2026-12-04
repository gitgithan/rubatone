import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseSettings } from "../../src/ui/app/settings";

const cfg = { numRuns: 300, seed: 20261204 };

describe("parseSettings", () => {
  it("property: never throws on arbitrary strings and always returns a valid shape", () => {
    fc.assert(fc.property(fc.oneof(fc.string(), fc.json(), fc.constant(null)), (raw) => {
      const s = parseSettings(raw);
      expect([null, "small", "medium", "large"]).toContain(s.handSize);
      expect(s.pxPerMm === null || (s.pxPerMm > 0.5 && s.pxPerMm < 50)).toBe(true);
    }), cfg);
  });
  it("keeps valid stored values and drops invalid ones", () => {
    expect(parseSettings('{"handSize":"large","pxPerMm":4}')).toEqual({ handSize: "large", pxPerMm: 4 });
    expect(parseSettings('{"handSize":"huge","pxPerMm":-1}')).toEqual({ handSize: null, pxPerMm: null });
    expect(parseSettings("null")).toEqual({ handSize: null, pxPerMm: null });
  });
});
