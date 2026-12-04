import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { bandFromDrag, minBandFraction, normalizeBands, MIN_BAND_PX, READ_DPI, type Band } from "../../src/core/crop";

const frac = fc.double({ min: -0.2, max: 1.2, noNaN: true });
const band = fc.record({ page: fc.integer({ min: 1, max: 4 }), a: fc.double({ min: 0, max: 1, noNaN: true }), b: fc.double({ min: 0, max: 1, noNaN: true }) })
  .map(({ page, a, b }) => bandFromDrag(page, a, b, minBandFraction(842)));

describe("crop properties (R12)", () => {
  it("property: a band from any drag lies on the page and is never shorter than one staff at the reading resolution", () => {
    fc.assert(fc.property(frac, frac, fc.integer({ min: 200, max: 2000 }), (y0, y1, heightPt) => {
      const m = minBandFraction(heightPt), b = bandFromDrag(1, y0, y1, m);
      expect(b.top).toBeGreaterThanOrEqual(0);
      expect(b.bottom).toBeLessThanOrEqual(1);
      expect((b.bottom - b.top) * (heightPt / 72) * READ_DPI).toBeGreaterThanOrEqual(Math.min(MIN_BAND_PX, (heightPt / 72) * READ_DPI) - 1e-6);
    }), { numRuns: 500, seed: 20261205 });
  });

  it("property: normalizing gives reading order, no overlaps, covers every selected point, and is idempotent", () => {
    fc.assert(fc.property(fc.array(band, { maxLength: 15 }), (bands) => {
      const n = normalizeBands(bands);
      for (let i = 1; i < n.length; i++) {
        const a = n[i - 1]!, b = n[i]!;
        expect(a.page < b.page || (a.page === b.page && a.bottom < b.top)).toBe(true);
      }
      for (const b of bands) expect(n.some((x: Band) => x.page === b.page && x.top <= b.top && x.bottom >= b.bottom)).toBe(true);
      expect(normalizeBands(n)).toEqual(n);
    }), { numRuns: 400, seed: 20261205 });
  });
});
