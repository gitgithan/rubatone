import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { CARD_MM, WHITE_MM, keyboardGeometry, keyboardWidthMm, pxPerMm, reachMm, sizeFromReach } from "../../src/core/handsize";

const cfg = { numRuns: 200, seed: 20261204 };

describe("handsize", () => {
  it("one octave spans 7 white keys, about 165 mm", () => {
    const g = keyboardGeometry(12);
    expect(g.filter((k) => !k.black)).toHaveLength(8);
    expect(g.find((k) => k.semitone === 12)!.xMm).toBeCloseTo(7 * WHITE_MM);
    expect(7 * WHITE_MM).toBeGreaterThan(160);
    expect(7 * WHITE_MM).toBeLessThan(170);
  });

  it("C to the E a tenth above has 10 white and 7 black keys", () => {
    const g = keyboardGeometry(16);
    expect(g.filter((k) => !k.black)).toHaveLength(10);
    expect(g.filter((k) => k.black)).toHaveLength(7);
    expect(keyboardWidthMm(16)).toBeCloseTo(10 * WHITE_MM);
  });

  it("property: a card drawn at any scale measures the card width in mm", () => {
    fc.assert(fc.property(fc.double({ min: 50, max: 2000, noNaN: true }), (cardPx) => {
      expect(cardPx / pxPerMm(cardPx)).toBeCloseTo(CARD_MM, 6);
    }), cfg);
  });

  it("rejects a zero, negative or non-numeric card width", () => {
    for (const bad of [0, -3, NaN, Infinity]) expect(() => pxPerMm(bad)).toThrow(RangeError);
  });

  it("property: black keys sit between two white keys and never overlap each other", () => {
    const g = keyboardGeometry(16);
    const blacks = g.filter((k) => k.black).sort((a, b) => a.xMm - b.xMm);
    for (let i = 1; i < blacks.length; i++) expect(blacks[i]!.xMm).toBeGreaterThan(blacks[i - 1]!.xMm + blacks[i - 1]!.widthMm);
    for (const b of blacks) expect(b.xMm % WHITE_MM).not.toBe(0);
  });

  it("property: a longer reach never gives a smaller hand size", () => {
    const rank = { small: 0, medium: 1, large: 2 } as const;
    fc.assert(fc.property(fc.integer({ min: 0, max: 24 }), fc.integer({ min: 0, max: 24 }), (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      expect(rank[sizeFromReach(lo)]).toBeLessThanOrEqual(rank[sizeFromReach(hi)]);
    }), cfg);
  });

  it("octave is small, ninth is medium, tenth is large (R4.1)", () => {
    expect(sizeFromReach(12)).toBe("small");
    expect(sizeFromReach(14)).toBe("medium");
    expect(sizeFromReach(16)).toBe("large");
    expect(sizeFromReach(9)).toBe("small");
  });

  it("property: reach in mm grows with the key reached", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 15 }), (s) => {
      expect(reachMm(s + 1)).toBeGreaterThanOrEqual(reachMm(s) - WHITE_MM); // a black key can end left of the next white
      expect(reachMm(s)).toBeGreaterThan(0);
    }), cfg);
  });
});
