import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { PPQ } from "../../src/core/types";
import type { Bar, Hand, Note, Score } from "../../src/core/types";
import { repairBars, barReport } from "../../src/core/bars";

type Spec = [Hand, number, number, number]; // hand, midi, offset, duration
const mk = (bars: { expected: number; notes: Spec[] }[], beats = 4): Score => {
  const notes: Note[] = [];
  const outBars: Bar[] = [];
  let start = 0;
  bars.forEach((b, i) => {
    let w = 0;
    b.notes.forEach(([hand, midi, offset, duration], j) => {
      notes.push({ id: `b${i + 1}n${j}`, hand, midi, start: start + offset, duration, bar: i + 1, voice: 1 });
      w = Math.max(w, offset + duration);
    });
    outBars.push({ number: i + 1, start, expected: b.expected, written: w, status: "ok" });
    start += b.expected;
  });
  notes.sort((a, c) => a.start - c.start);
  return { title: "t", timeSignature: { beats, beatType: 4 }, keyFifths: 0, tempoBpm: 90, notes, bars: outBars };
};
const seq = (hand: Hand, durs: number[], midi = 60): Spec[] => {
  let o = 0;
  return durs.map((d, i) => { const s: Spec = [hand, midi + i, o, d]; o += d; return s; });
};

const DURS = [PPQ / 2, PPQ, 2 * PPQ];
const arbBars = fc.array(
  fc.record({
    expected: fc.constantFrom(3 * PPQ, 4 * PPQ),
    rh: fc.array(fc.constantFrom(...DURS, 3 * PPQ), { minLength: 0, maxLength: 8 }),
    lh: fc.array(fc.constantFrom(...DURS, 4 * PPQ), { minLength: 0, maxLength: 6 }),
  }), { minLength: 1, maxLength: 6 },
).map((bs) => mk(bs.map((b) => ({ expected: b.expected, notes: [...seq("R", b.rh, 60), ...seq("L", b.lh, 40)] }))));
const arbFitting = fc.array(
  fc.record({ expected: fc.constant(4 * PPQ), rh: fc.constantFrom([PPQ, PPQ, 2 * PPQ], [4 * PPQ], [PPQ / 2, PPQ / 2, 3 * PPQ]) }),
  { minLength: 1, maxLength: 6 },
).map((bs) => mk(bs.map((b) => ({ expected: b.expected, notes: seq("R", [...b.rh]) }))));

const cfg = { numRuns: 200, seed: 20261204 };
const key = (s: Score) => s.notes.map((n) => `${n.hand}${n.midi}@${n.bar}`).sort();

describe("repairBars properties", () => {
  // Property: notes of ok/repaired bars end within their bar; bar starts are running sums of expected.
  it("notes fit and bars are re-timed", () => {
    fc.assert(fc.property(arbBars, (s) => {
      const r = repairBars(s);
      let sum = 0;
      for (const b of r.bars) {
        expect(b.start).toBe(sum);
        sum += b.expected;
        if (b.status === "needs-review") continue;
        for (const n of r.notes.filter((x) => x.bar === b.number)) {
          expect(n.start).toBeGreaterThanOrEqual(b.start);
          expect(n.start + n.duration).toBeLessThanOrEqual(b.start + b.expected);
        }
      }
    }), cfg);
  });
  // Property (idempotence): repairing twice equals repairing once.
  it("is idempotent", () => {
    fc.assert(fc.property(arbBars, (s) => {
      const r = repairBars(s);
      expect(repairBars(r)).toEqual(r);
    }), cfg);
  });
  // Property: a score whose bars all fit keeps identical notes; all bars "ok".
  it("leaves fitting scores unchanged", () => {
    fc.assert(fc.property(arbFitting, (s) => {
      const r = repairBars(s);
      expect(r.notes).toEqual(s.notes);
      expect(r.bars.every((b) => b.status === "ok")).toBe(true);
    }), cfg);
  });
  // Property: the multiset of (hand, midi, bar) is preserved.
  it("creates and deletes no notes", () => {
    fc.assert(fc.property(arbBars, (s) => {
      expect(key(repairBars(s))).toEqual(key(s));
    }), cfg);
  });
  // Property: input is not mutated.
  it("does not mutate its input", () => {
    fc.assert(fc.property(arbBars, (s) => {
      const copy = structuredClone(s);
      repairBars(s);
      expect(s).toEqual(copy);
    }), cfg);
  });
});

describe("repairBars examples", () => {
  it("repairs a quarter misread as a half in 4/4", () => {
    const s = mk([{ expected: 4 * PPQ, notes: seq("R", [PPQ, PPQ, 2 * PPQ, PPQ]) }, { expected: 4 * PPQ, notes: seq("R", [4 * PPQ]) }]);
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("repaired");
    expect(r.notes.find((n) => n.id === "b1n2")!.duration).toBe(PPQ);
    expect(r.notes.find((n) => n.id === "b2n0")!.start).toBe(4 * PPQ); // later bar no longer shifted
    expect(barReport(r)).toEqual({ ok: 1, repaired: 1, needsReview: 0, reviewBars: [] });
  });
  it("flags a bar with two equally plausible fixes", () => {
    // two half notes + a half: either of the first two (or the third) could be the quarter
    const s = mk([{ expected: 4 * PPQ, notes: seq("R", [2 * PPQ, 2 * PPQ, 2 * PPQ]) }]);
    // shortening any one half by a half gives a quarter-length gap-free fit? 2+2+... = 6; one fix of 2 beats
    // yields half, half, (0 left): only a duration of 0 would do, so no candidate: needs-review.
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("needs-review");
    expect(r.notes.every((n) => n.start + n.duration <= 4 * PPQ)).toBe(true);
    expect(r.notes).toHaveLength(3);
  });
  it("flags an ambiguous bar where two different notes could each be fixed", () => {
    // 5 beats in 4/4 as q, h, h: shorten either half to a quarter
    const s = mk([{ expected: 4 * PPQ, notes: seq("R", [PPQ, 2 * PPQ, 2 * PPQ]) }]);
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("needs-review");
    expect(barReport(r).reviewBars).toEqual([1]);
  });
  it("handles a 6/4 bar read as 37/6 beats", () => {
    // 6 beats expected; written 37/6 = 6 beats + 1/6: a sixth-of-a-beat extra on the last note.
    const exp = 6 * PPQ;
    const s = mk([{ expected: exp, notes: [...seq("R", [2 * PPQ, 2 * PPQ, 2 * PPQ + PPQ / 6])] }], 6);
    const r = repairBars(s);
    // 2*PPQ+PPQ/6 is not standard, but shortening it to 2*PPQ is the only exact fit
    expect(r.bars[0]!.status).toBe("repaired");
    expect(r.notes[2]!.duration).toBe(2 * PPQ);
  });
  it("treats a trailing gap as a rest", () => {
    const s = mk([{ expected: 4 * PPQ, notes: seq("R", [PPQ, PPQ]) }]);
    expect(repairBars(s).bars[0]!.status).toBe("ok");
  });
});
