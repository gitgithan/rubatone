import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { PPQ } from "../../src/core/types";
import type { Bar, Hand, Note, Score } from "../../src/core/types";
import { repairBars, STANDARD_DURATIONS } from "../../src/core/bars";
import { parseMusicXML } from "../../src/core/score";

// Simile triplets: printed editions mark the "3" on the first bars only. homr then reads the later
// figures as plain eighths, so the voice runs exactly 3/2 of the bar. See .kiro/specs/simile-triplets/bugfix.md.

interface V { hand: Hand; voice: number; durs: number[]; midi: number }
interface BarSpec { expected: number; voices: V[] }

/** Build a score. Notes of each voice are laid back to back from the bar start. Ids encode bar/hand/voice/index. */
const build = (bars: BarSpec[]): Score => {
  const notes: Note[] = [];
  const outBars: Bar[] = [];
  let start = 0;
  bars.forEach((b, i) => {
    let written = 0;
    for (const v of b.voices) {
      let o = 0;
      v.durs.forEach((d, j) => {
        notes.push({ id: `b${i + 1}${v.hand}${v.voice}n${j}`, hand: v.hand, midi: v.midi + j, start: start + o, duration: d, bar: i + 1, voice: v.voice });
        o += d;
      });
      written = Math.max(written, o);
    }
    outBars.push({ number: i + 1, start, expected: b.expected, written, status: written === b.expected ? "ok" : "needs-review" });
    start += b.expected;
  });
  notes.sort((a, c) => a.start - c.start);
  return { title: "t", timeSignature: { beats: 4, beatType: 4 }, keyFifths: 0, tempoBpm: 90, notes, bars: outBars };
};

const E = PPQ / 2; // eighth
const BEATS_4 = 4 * PPQ;
const BEATS_3 = 3 * PPQ;

/** Standard durations (multiples of an eighth) whose 2/3 is also standard: eighth, quarter, dotted quarter, dotted half. */
const SCALABLE = [E, PPQ, 1.5 * PPQ, 3 * PPQ];

/** A voice of scalable notes that ends exactly at `total` ticks (prefix of the draw, then eighths fill the rest). */
const voiceTo = (total: number) =>
  fc.array(fc.constantFrom(...SCALABLE), { minLength: 0, maxLength: 12 }).map((draw) => {
    const durs: number[] = [];
    let sum = 0;
    for (const d of draw) { if (sum + d > total) break; durs.push(d); sum += d; }
    while (sum < total) { durs.push(E); sum += E; }
    return durs;
  });

const arbExpected = fc.constantFrom(BEATS_3, BEATS_4);
const arbOverfull = arbExpected.chain((expected) =>
  fc.record({
    before: fc.boolean(),
    expected: fc.constant(expected),
    rh: voiceTo((expected * 3) / 2),
    lh: fc.option(voiceTo((expected * 3) / 2), { nil: undefined }),
  }));

const cfg = { numRuns: 200, seed: 20261205 };

const scoreOf = (c: { before: boolean; expected: number; rh: number[]; lh: number[] | undefined }) => {
  const fit: BarSpec = { expected: c.expected, voices: [{ hand: "R", voice: 1, durs: [c.expected], midi: 72 }] };
  const bad: BarSpec = {
    expected: c.expected,
    voices: [{ hand: "R", voice: 1, durs: c.rh, midi: 60 }, ...(c.lh ? [{ hand: "L" as Hand, voice: 1, durs: c.lh, midi: 40 }] : [])],
  };
  return build(c.before ? [fit, bad, fit] : [bad, fit]);
};

describe("repairBars: simile triplets", () => {
  // Property: a voice of standard notes that runs exactly 3/2 of its bar is read as triplets: every offset and
  // duration is scaled by 2/3, the bar is "repaired", and note order and pitches are unchanged.
  it("scales a voice that overruns by exactly 3/2", () => {
    fc.assert(fc.property(arbOverfull, (c) => {
      const s = scoreOf(c);
      const bar = c.before ? 2 : 1;
      const r = repairBars(s);
      const rb = r.bars.find((b) => b.number === bar)!;
      const ob = s.bars.find((b) => b.number === bar)!;
      expect(rb.status).toBe("repaired");
      const olds = s.notes.filter((n) => n.bar === bar);
      for (const o of olds) {
        const n = r.notes.find((x) => x.id === o.id)!;
        expect(n.midi).toBe(o.midi);
        expect(n.start - rb.start).toBe(((o.start - ob.start) * 2) / 3);
        expect(n.duration).toBe((o.duration * 2) / 3);
        expect(STANDARD_DURATIONS).toContain(n.duration);
      }
      // order inside each voice unchanged
      const order = (sc: Score) => sc.notes.filter((n) => n.bar === bar).sort((a, b) => a.start - b.start || a.midi - b.midi).map((n) => n.id);
      expect(order(r)).toEqual(order(s));
      // all notes stay inside the bar, the other bars are untouched
      for (const n of r.notes.filter((x) => x.bar === bar)) expect(n.start + n.duration).toBeLessThanOrEqual(rb.start + rb.expected);
      for (const n of s.notes.filter((x) => x.bar !== bar)) {
        const m = r.notes.find((x) => x.id === n.id)!;
        expect([m.start, m.duration]).toEqual([n.start, n.duration]);
      }
      expect(repairBars(r)).toEqual(r);
    }), cfg);
  });

  // Property: bars that fit, or overrun by any other factor, are never scaled.
  const arbOther = fc.record({
    eighths: fc.constantFrom(6, 8),
    extra: fc.double({ min: 1, max: 2.5, noNaN: true }),
  }).map(({ eighths, extra }) => {
    // total eighth count k with k != 1.5 * eighths; k >= eighths (k == eighths fits)
    let k = Math.round(eighths * extra);
    if (k * 2 === eighths * 3) k += 1;
    return { eighths, k };
  });
  it("does not scale bars that fit or overrun by another factor", () => {
    fc.assert(fc.property(arbOther, ({ eighths, k }) => {
      const s = build([{ expected: eighths * E, voices: [{ hand: "R", voice: 1, durs: Array<number>(k).fill(E), midi: 60 }] }]);
      const r = repairBars(s);
      const first = r.notes.find((n) => n.id === "b1R1n0")!;
      expect([first.start, first.duration]).toEqual([0, E]); // a scaled note would have duration E * 2/3
      if (k === eighths) {
        expect(r.notes).toEqual(s.notes);
        expect(r.bars[0]!.status).toBe("ok");
      } else {
        // overrun of at least one eighth cannot be fixed by one shortened note: not claimed repaired
        expect(r.bars[0]!.status).toBe("needs-review");
      }
    }), cfg);
  });

  // Example: a bar whose 3/2 voice cannot be scaled to standard durations is left alone (three halves in 4/4).
  it("does not scale when a scaled duration is not standard", () => {
    const s = build([{ expected: BEATS_4, voices: [{ hand: "R", voice: 1, durs: [2 * PPQ, 2 * PPQ, 2 * PPQ], midi: 60 }] }]);
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("needs-review");
    expect(r.notes.find((n) => n.id === "b1R1n0")!.duration).toBe(2 * PPQ);
  });

  // Example in the shape of the Moonlight accompaniment: 12 plain eighths in 4/4 become 4 beats of triplets.
  it("reads twelve plain eighths in 4/4 as four triplet groups", () => {
    const s = build([{ expected: BEATS_4, voices: [{ hand: "R", voice: 2, durs: Array<number>(12).fill(E), midi: 56 }] }]);
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("repaired");
    const starts = r.notes.map((n) => n.start);
    expect(starts).toEqual(Array.from({ length: 12 }, (_, i) => (i * PPQ) / 3));
    expect(r.notes.every((n) => n.duration === PPQ / 3)).toBe(true);
  });

  // Example on the real homr fixture. Contrary to the first diagnosis, neither voice of bar 2 is exactly 3/2 of
  // the bar: the melody ends at 57/48 and the accompaniment at 54/48 (homr dropped a whole triplet group),
  // so there is no exact 3/2 overrun to read as triplets. The bar must stay flagged and nothing must be scaled.
  it("moonlight line 1: bar 2 is not guessed at (voices overrun by 57/48 and 54/48)", () => {
    const xml = readFileSync(join(__dirname, "..", "fixtures", "moonlight-line1-homr.musicxml"), "utf8");
    const parsed = parseMusicXML(xml);
    const r = repairBars(parsed);
    const b2 = r.bars.find((b) => b.number === 2)!;
    expect(b2.status).toBe("needs-review");
    const before = parsed.notes.filter((n) => n.bar === 2).find((n) => n.voice === 2 && n.midi === 56)!;
    const after = r.notes.find((n) => n.id === before.id)!;
    expect(after.duration).toBe(before.duration); // an eighth stays an eighth (840 ticks), not a triplet eighth
    expect(r.bars.find((b) => b.number === 1)!.status).toBe("ok");
    expect(r.bars.find((b) => b.number === 3)!.status).toBe("ok");
  });
});
