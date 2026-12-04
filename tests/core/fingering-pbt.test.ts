// T21: property-based checks of the fingering search (R4.1), written by the pbt-verifier.
// Real failures are kept failing on purpose. Each shrunk counterexample is pinned below as an
// explicit example test, and each defect has a bugfix spec under .kiro/specs/fingering-*/.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { assignFingering, fingerScore } from "../../src/core/fingering";
import { parseMusicXML } from "../../src/core/score";
import { makeLayer } from "../../src/core/layers";
import type { Hand, HandSize, LayerLevel, Note } from "../../src/core/types";

const CFG = { numRuns: 200, seed: 21 };
const sizes: HandSize[] = ["small", "medium", "large"];
const sizeArb = fc.constantFrom<HandSize>(...sizes);
const handArb = fc.constantFrom<Hand>("R", "L");
const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number) => BLACK.has(((m % 12) + 12) % 12);

const mk = (id: string, hand: Hand, midi: number, start: number): Note =>
  ({ id, hand, midi, start, duration: 1680, bar: 1, voice: 1 });
/** Monophonic line: one note per beat. */
const line = (hand: Hand, pitches: number[]) => pitches.map((p, i) => mk(`n${i}`, hand, p, i * 1680));
const fingersOf = (ns: Note[], r: { fingers: Record<string, number> }) => ns.map((n) => r.fingers[n.id]);

describe("fingering PBT (T21)", () => {
  it("P1: a 1-2 semitone step in the hand's direction from finger 2-4 uses finger f+1", () => {
    // Property: with the first note on finger f in 2..4, a step of 1 or 2 semitones in the hand's
    // direction (up for RH, down for LH, mirrored) is played by the next finger f+1, with no
    // thumb crossing and no skipped finger.
    fc.assert(fc.property(handArb, sizeArb, fc.integer({ min: 2, max: 4 }), fc.integer({ min: 48, max: 76 }),
      fc.integer({ min: 1, max: 2 }), (hand, size, f, start, step) => {
        const ns = line(hand, [start, hand === "R" ? start + step : start - step]);
        const r = assignFingering(ns, hand, size, { n0: f });
        return r.fingers.n0 === f && r.fingers.n1 === f + 1;
      }), CFG);
  });

  it("P2: notes inside a 4-semitone window are fingered in the hand's direction", () => {
    // Property: if all pitches of a monophonic passage fit in a 4-semitone window (five fingers,
    // at most five pitches), the hand stays in one position: for any two notes with pitch p < q,
    // RH gives f(p) < f(q) and LH gives f(p) > f(q).
    // Domain: the window's thumb note (lowest for RH, highest for LH) is a white key. When it is
    // black, crossing the thumb to avoid it (chromatic 3-1) is an accepted fingering, not a defect.
    fc.assert(fc.property(handArb, sizeArb, fc.integer({ min: 48, max: 76 }),
      fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 2, maxLength: 12 }), (hand, size, lo, offs) => {
        const ps = offs.map((o) => lo + o);
        const thumbNote = hand === "R" ? Math.min(...ps) : Math.max(...ps);
        fc.pre(!isBlack(thumbNote));
        const ns = line(hand, ps);
        const r = assignFingering(ns, hand, size);
        for (const a of ns) for (const b of ns) {
          if (a.midi >= b.midi) continue;
          const fa = r.fingers[a.id]!, fb = r.fingers[b.id]!;
          if (hand === "R" ? !(fa < fb) : !(fa > fb)) return false;
        }
        return true;
      }), CFG);
  });

  it("P3: a leap of 12+ semitones never reuses a finger unless flagged shift", () => {
    // Property: between consecutive notes of a monophonic line, a leap of 12 or more semitones
    // played by the same finger is always flagged "shift" on the second note (R4.3).
    const stepArb = fc.oneof(fc.integer({ min: -4, max: 4 }), fc.constantFrom(12, -12, 13, -13, 15, -15, 19, -19));
    fc.assert(fc.property(handArb, sizeArb, fc.integer({ min: 48, max: 72 }),
      fc.array(stepArb, { minLength: 1, maxLength: 15 }), (hand, size, start, steps) => {
        const ps = [start];
        for (const s of steps) ps.push(Math.min(108, Math.max(21, ps[ps.length - 1]! + s)));
        const ns = line(hand, ps);
        const r = assignFingering(ns, hand, size);
        for (let i = 1; i < ns.length; i++) {
          const a = ns[i - 1]!, b = ns[i]!;
          if (Math.abs(b.midi - a.midi) < 12 || r.fingers[a.id] !== r.fingers[b.id]) continue;
          if (!r.flags.some((fl) => fl.noteId === b.id && fl.reason === "shift")) return false;
        }
        return true;
      }), CFG);
  });

  it("P4: the three example pieces at layers 1-4 and all hand sizes give every note a finger 1..5", () => {
    // Property (exhaustive over the bundled inputs): for each example piece, layer and hand size,
    // every note of the layer gets a finger from 1 to 5 in its own hand's result.
    // Demo pieces plus the machine-read fixtures (kept for their dense chords).
    const files = ["public/examples/ode_to_joy", "public/examples/moonlight_sonata_mvt1", "public/examples/clair_de_lune",
      "tests/fixtures/bach_minuet_anh118", "tests/fixtures/burgmuller_arabesque_op100", "tests/fixtures/chopin_prelude_op28_4"];
    const missing: string[] = [];
    for (const f of files) {
      const score = parseMusicXML(readFileSync(`${f}.musicxml`, "utf8"));
      for (const lv of [1, 2, 3, 4] as LayerLevel[]) {
        const layer = makeLayer(score, lv, "both");
        for (const size of sizes) {
          const res = fingerScore(layer.notes, size);
          for (const n of layer.notes) {
            const fg = res[n.hand].fingers[n.id];
            if (!(fg !== undefined && Number.isInteger(fg) && fg >= 1 && fg <= 5)) {
              missing.push(`${f} L${lv} ${size} ${n.id} (${n.hand} midi ${n.midi} bar ${n.bar}): ${fg}`);
            }
          }
        }
      }
    }
    expect(missing.slice(0, 10)).toEqual([]);
  });
});

// Shrunk counterexamples, pinned as regression cases. They assert the expected behavior,
// so they fail until the defect is fixed.
describe("fingering PBT counterexamples (T21)", () => {
  it("P1 regression: RH small hand, finger 2 then a whole step up takes finger 3, not 4", () => {
    // Shrunk: hand R, size small, f 2, start 48, step 2. Bug: fingering-step-skip.
    const ns = line("R", [48, 50]);
    const r = assignFingering(ns, "R", "small", { n0: 2 });
    expect(fingersOf(ns, r)).toEqual([2, 3]);
  });
  it("P1 regression: LH small hand, finger 3 then a whole step down takes finger 4, not 5", () => {
    const ns = line("L", [55, 53]);
    const r = assignFingering(ns, "L", "small", { n0: 3 });
    expect(fingersOf(ns, r)).toEqual([3, 4]);
  });
  it("P2 regression: RH medium C-E-D stays in five-finger position (1 3 2, not 1 3 1)", () => {
    // Bug: fingering-position-drift. D gets the thumb that just played C.
    const ns = line("R", [60, 64, 62]);
    const r = assignFingering(ns, "R", "medium");
    expect(fingersOf(ns, r)).toEqual([1, 3, 2]);
  });
  it("P3 regression: RH small octave leap 60 -> 72 on the same finger is flagged shift", () => {
    // Bug: fingering-octave-shift. The thumb jumps exactly 12 semitones with no flag.
    const ns = line("R", [60, 72, 74, 76, 77, 79]);
    const r = assignFingering(ns, "R", "small");
    const same = r.fingers.n0 === r.fingers.n1;
    const flagged = r.flags.some((fl) => fl.noteId === "n1" && fl.reason === "shift");
    expect(same && !flagged).toBe(false);
  });
});
