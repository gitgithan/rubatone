import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { findStaves } from "../../src/core/staves";

// A synthetic page: a list of row darkness values with staff lines, other marks and noise drawn in.
function page(height: number, lines: { y: number; thick: number; frac: number }[], noise: number[]) {
  const d = noise.length >= height ? noise.slice(0, height) : [...noise, ...new Array(height - noise.length).fill(0)];
  for (const l of lines) for (let t = 0; t < l.thick; t++) if (l.y + t < height) d[l.y + t] = l.frac;
  return d;
}
const noiseRows = (n: number) => fc.array(fc.double({ min: 0, max: 0.3, noNaN: true }), { minLength: n, maxLength: n });

describe("staff detection (R12 guard)", () => {
  it("property: k well-separated printed staves are counted exactly", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 14, max: 30 }), fc.integer({ min: 1, max: 3 }), noiseRows(2400), (k, space, thick, noise) => {
      const lines = [];
      for (let s = 0; s < k; s++) for (let l = 0; l < 5; l++) lines.push({ y: 100 + s * (space * 4 + space * 5) + l * space, thick, frac: 0.75 });
      expect(findStaves(page(2400, lines, noise), 300)).toBe(k);
    }), { numRuns: 200, seed: 20261205 });
  });

  it("property: lined paper (evenly spaced lines with no gaps between groups) is not sheet music", () => {
    fc.assert(fc.property(fc.integer({ min: 12, max: 40 }), fc.integer({ min: 14, max: 30 }), (n, space) => {
      const lines = Array.from({ length: n }, (_, i) => ({ y: 50 + i * space, thick: 2, frac: 0.9 }));
      expect(findStaves(page(50 + n * space + 50, lines, []), 300)).toBe(0);
    }), { numRuns: 100, seed: 20261205 });
  });

  it("property: text, photos and blank pages (no long lines) have no staves", () => {
    fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 0.39, noNaN: true }), { minLength: 50, maxLength: 3000 }), (rows) => {
      expect(findStaves(rows, 300)).toBe(0);
    }), { numRuns: 200, seed: 20261205 });
  });

  it("thick bars (a black box) are not staff lines", () => {
    const lines = Array.from({ length: 5 }, (_, i) => ({ y: 100 + i * 20, thick: 12, frac: 1 }));
    expect(findStaves(page(400, lines, []), 300)).toBe(0);
  });
});

describe("staff detection on real crops", () => {
  it("a staff followed by a fainter beam at the same spacing still counts (Moonlight crop, line 2)", () => {
    const lines = [310, 331, 352, 372, 393].map((y) => ({ y, thick: 3, frac: 0.91 }));
    expect(findStaves(page(528, [...lines, { y: 413, thick: 4, frac: 0.44 }], []), 300)).toBe(1);
  });
});
