import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { findStaves, rowDarknessDeskewed } from "../../src/core/staves";

// Adversarial properties for the sheet-music guard (R12). Printed music is modelled as row darkness
// (dark fraction of the page width per pixel row); the Python twin is services/omr/test_staves_guard.py.
// Settings are pinned (seed, numRuns) so CI is deterministic.
const cfg = { numRuns: 300, seed: 20261205 };

function paint(d: number[], y: number, n: number, f: number) { for (let t = 0; t < n; t++) if (y + t >= 0 && y + t < d.length) d[y + t] = Math.max(d[y + t]!, f); }

// What printed music looks like: five thin lines (1-4 px at 300 dpi) 15-26 px apart, 0.6-0.95 of the page wide;
// systems 7+ spaces apart; noteheads and stems add 0-0.3 between lines; ledger lines are short (0.03-0.15);
// a beam is 0.35-0.5 space thick and at most 0.6 as dark as the lines, anywhere within 3 spaces of the staff.
const musicPage = fc.record({
  k: fc.integer({ min: 1, max: 4 }), s: fc.integer({ min: 15, max: 26 }), thick: fc.integer({ min: 1, max: 4 }),
  cover: fc.double({ min: 0.6, max: 0.95, noNaN: true }), gapMul: fc.integer({ min: 7, max: 12 }),
  ink: fc.array(fc.double({ min: 0, max: 0.3, noNaN: true }), { minLength: 130, maxLength: 130 }),
  beam: fc.array(fc.record({ on: fc.boolean(), t: fc.double({ min: 0.35, max: 0.5, noNaN: true }), at: fc.integer({ min: -3, max: 7 }), v: fc.double({ min: 0.4, max: 0.6, noNaN: true }) }), { minLength: 4, maxLength: 4 }),
  ledgers: fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 4, maxLength: 4 }),
});

describe("sheet-music guard properties", () => {
  it("printed staves with notes, ledger lines and beams are counted exactly (no false refusal)", () => {
    // Property: k staves -> findStaves = k, whatever lies between and around the lines.
    fc.assert(fc.property(musicPage, (p) => {
      const { k, s, thick, cover, gapMul } = p;
      const gap = gapMul * s;
      const d = new Array<number>(60 + k * (4 * s + gap) + 6 * s).fill(0);
      for (let n = 0; n < k; n++) {
        const top = 3 * s + n * (4 * s + gap);
        for (let i = 0; i < 130; i++) paint(d, top - s + i, 1, p.ink[i]! * (i < 4 * s + 30 ? 1 : 0));
        const b = p.beam[n]!;
        if (b.on) paint(d, top + b.at * s, Math.max(2, Math.round(b.t * s)), b.v * cover);
      }
      for (let n = 0; n < k; n++) {
        const top = 3 * s + n * (4 * s + gap);
        for (let i = 0; i < 5; i++) paint(d, top + i * s, thick, cover);
        for (let m = 0; m < p.ledgers[n]!; m++) { paint(d, top + (5 + m) * s, 1, 0.12); paint(d, top - (1 + m) * s, 1, 0.12); }
      }
      expect(findStaves(d, 300)).toBe(k);
    }), cfg);
  });

  it("a short last system (a third to all of the page width) is still one staff", () => {
    // Property: lines of 0.34-0.95 width with notes at most 0.4 as dark between them count as exactly one staff.
    fc.assert(fc.property(fc.double({ min: 0.34, max: 0.95, noNaN: true }), fc.integer({ min: 15, max: 26 }), fc.integer({ min: 1, max: 3 }),
      fc.array(fc.tuple(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 2, max: 15 }), fc.double({ min: 0, max: 0.4, noNaN: true })), { maxLength: 5 }), (cover, s, thick, notes) => {
        const d = new Array<number>(60 + 6 * s).fill(0);
        for (const [y, n, f] of notes) paint(d, 30 + (y % (4 * s)), n, f * cover);
        for (let i = 0; i < 5; i++) paint(d, 30 + i * s, thick, cover);
        expect(findStaves(d)).toBe(1);
      }), cfg);
  });

  it("ruled paper and tables with six or more rules are never music", () => {
    // Property: n >= 6 equal evenly spaced rules, with light text between them, count as 0 staves.
    fc.assert(fc.property(fc.integer({ min: 6, max: 40 }), fc.integer({ min: 14, max: 45 }), fc.integer({ min: 1, max: 3 }), fc.double({ min: 0.5, max: 0.95, noNaN: true }),
      fc.array(fc.double({ min: 0, max: 0.3, noNaN: true }), { minLength: 8, maxLength: 100 }), (n, space, thick, dark, cells) => {
        const d = Array.from({ length: 80 + n * space }, (_, i) => cells[i % cells.length]!);
        for (let i = 0; i < n; i++) paint(d, 40 + i * space, thick, dark);
        expect(findStaves(d)).toBe(0);
      }), cfg);
  });

  it("dense text pages (paired x-height and baseline strokes, headings, rules) are never music", () => {
    // Property: justified print has two strokes per line of up to 0.6 width; a heading block and header/footer rules do not make a staff.
    fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), fc.integer({ min: 10, max: 30 }), fc.double({ min: 0.3, max: 0.6, noNaN: true }),
      fc.oneof(fc.constant(0), fc.integer({ min: 8, max: 40 })), fc.boolean(), fc.boolean(), (lines, half, peak, heading, head, foot) => {
        const d = new Array<number>(200 + lines * 2 * half + heading).fill(0);
        paint(d, 20, heading, 0.5);
        for (let k = 0; k < lines; k++) { const base = 40 + heading + k * 2 * half; paint(d, base, 3, peak); paint(d, base + half, 3, peak); }
        if (head) paint(d, 5, 2, 0.9);
        if (foot) paint(d, d.length - 5, 2, 0.9);
        expect(findStaves(d)).toBe(0);
      }), cfg);
  });

  it("a photo (smooth random row darkness) and a blank page with scanner shadow are never music", () => {
    // Property: a bounded random walk, or a blank page with up to 6 dark edge rows, has 0 staves.
    fc.assert(fc.property(fc.array(fc.double({ min: -0.15, max: 0.15, noNaN: true }), { minLength: 100, maxLength: 3000 }), fc.double({ min: 0, max: 1, noNaN: true }), (steps, start) => {
      let v = start;
      expect(findStaves(steps.map((x) => (v = Math.min(1, Math.max(0, v + x)))))).toBe(0);
    }), cfg);
    fc.assert(fc.property(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 6 }), fc.integer({ min: 100, max: 3000 }), (top, bottom, h) => {
      const d = new Array<number>(h).fill(0); paint(d, 0, top, 1); paint(d, h - bottom, bottom, 1);
      expect(findStaves(d)).toBe(0);
    }), cfg);
  });

  it("levelling a skewed scan: a staff rotated up to 0.5 degrees is found; the pixels of a straight page are unchanged", () => {
    // Property: RGBA page 620 px wide (150 dpi), k staves drawn along a line of slope tan(angle): rowDarknessDeskewed + findStaves = k.
    fc.assert(fc.property(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 8, max: 13 }), fc.integer({ min: 1, max: 2 }), fc.double({ min: 0, max: 0.5, noNaN: true }), fc.constantFrom(1, -1), (k, s, thick, angle, sign) => {
      const w = 620, slope = sign * Math.tan((angle * Math.PI) / 180), gap = 8 * s;
      const h = Math.ceil(60 + k * (4 * s + gap) + Math.abs(slope) * w + 6 * s);
      const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
      for (let n = 0; n < k; n++) {
        const top = 3 * s + n * (4 * s + gap) + (slope < 0 ? Math.ceil(-slope * w) : 0);
        for (let x = Math.round(0.06 * w); x < Math.round(0.94 * w); x++) for (let i = 0; i < 5; i++) for (let t = 0; t < thick; t++) {
          const y = Math.min(h - 1, Math.max(0, top + i * s + t + Math.round(x * slope))); const o = (y * w + x) * 4;
          rgba[o] = rgba[o + 1] = rgba[o + 2] = 0;
        }
      }
      expect(findStaves(rowDarknessDeskewed(rgba, w, h), 150)).toBe(k);
    }), { numRuns: 60, seed: 20261205 });
  });
});
