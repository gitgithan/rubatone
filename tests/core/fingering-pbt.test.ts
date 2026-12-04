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
    const files = ["public/examples/minuet_in_g", "public/examples/moonlight_sonata_mvt1", "public/examples/chopin_nocturne_op9_2", "public/examples/clair_de_lune", "public/examples/octave_climb", "tests/fixtures/ode_to_joy",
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

// ---- P5-P7: physical limits of the hand (bugfix: fingering-finger-span) ----
// Independent copy of the practical maximum span (semitones) per finger pair, medium hand.
// Small x0.85, large x1.15, rounded to whole semitones. Kept here on purpose, so the test does
// not follow a wrong change in the implementation.
const PRACTICAL: Record<string, number> = {
  "1-2": 10, "1-3": 12, "1-4": 13, "1-5": 14, "2-3": 4, "2-4": 6, "2-5": 9, "3-4": 3, "3-5": 6, "4-5": 3,
};
const SCALE: Record<HandSize, number> = { small: 85, medium: 100, large: 115 };
const practicalMax = (fa: number, fb: number, size: HandSize) =>
  Math.round((PRACTICAL[`${Math.min(fa, fb)}-${Math.max(fa, fb)}`]! * SCALE[size]) / 100);

type Fs = Record<string, number>;
const groupsOf = (ns: Note[], hand: Hand): Note[][] => {
  const by = new Map<number, Note[]>();
  for (const n of ns.filter((x) => x.hand === hand)) (by.get(n.start) ?? by.set(n.start, []).get(n.start)!).push(n);
  return [...by.keys()].sort((a, b) => a - b).map((k) => by.get(k)!.slice().sort((a, b) => a.midi - b.midi));
};
const flagged = (r: { flags: Array<{ noteId: string; reason: string }> }, id: string, ...reasons: string[]) =>
  r.flags.some((f) => f.noteId === id && reasons.includes(f.reason));

/** P5: every pair of fingers, in a chord or in consecutive single notes, stays within its practical span. */
function spanViolations(ns: Note[], res: Record<Hand, { fingers: Fs; flags: Array<{ noteId: string; reason: string }> }>, size: HandSize, label: string): string[] {
  const bad: string[] = [];
  for (const hand of ["L", "R"] as Hand[]) {
    const r = res[hand];
    const gs = groupsOf(ns, hand);
    const check = (a: Note, b: Note) => {
      const fa = r.fingers[a.id]!, fb = r.fingers[b.id]!;
      const d = Math.abs(b.midi - a.midi);
      if (fa === fb || d === 0) return;
      if (d > practicalMax(fa, fb, size) && !flagged(r, a.id, "stretch", "shift") && !flagged(r, b.id, "stretch", "shift")) {
        bad.push(`${label} ${hand} ${size} bar ${b.bar}: ${a.midi}:${fa} ${b.midi}:${fb} span ${d} > ${practicalMax(fa, fb, size)}`);
      }
    };
    gs.forEach((g, gi) => {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) check(g[i]!, g[j]!);
      const prev = gs[gi - 1];
      if (prev && prev.length === 1 && g.length === 1) check(prev[0]!, g[0]!);
    });
  }
  return bad;
}

/** P6: an octave dyad is fingered 1-5, or 1-4 for a large hand. */
function octaveViolations(ns: Note[], res: Record<Hand, { fingers: Fs }>, size: HandSize, label: string): string[] {
  const bad: string[] = [];
  for (const hand of ["L", "R"] as Hand[]) {
    for (const g of groupsOf(ns, hand)) {
      if (g.length !== 2 || g[1]!.midi - g[0]!.midi !== 12) continue;
      const fs = [res[hand].fingers[g[0]!.id]!, res[hand].fingers[g[1]!.id]!].sort((a, b) => a - b);
      const okPair = fs[0] === 1 && (fs[1] === 5 || (size === "large" && fs[1] === 4));
      if (!okPair) bad.push(`${label} ${hand} ${size} bar ${g[0]!.bar}: octave ${g[0]!.midi}+${g[1]!.midi} fingered ${fs.join("-")}`);
    }
  }
  return bad;
}

/** P7: left hand, a higher note at the same time never has a higher finger; for single notes a
 * higher finger on a higher pitch is a crossing and must be flagged (thumb with 2-4 is the
 * ordinary scale crossing). The right hand is mirrored. */
function orderViolations(ns: Note[], res: Record<Hand, { fingers: Fs; flags: Array<{ noteId: string; reason: string }> }>, size: HandSize, label: string): string[] {
  const bad: string[] = [];
  for (const hand of ["L", "R"] as Hand[]) {
    const r = res[hand];
    const dir = hand === "R" ? 1 : -1;
    const gs = groupsOf(ns, hand);
    gs.forEach((g, gi) => {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const a = g[i]!, b = g[j]!;
        if (a.midi < b.midi && (r.fingers[b.id]! - r.fingers[a.id]!) * dir < 0 && gi >= 0) {
          bad.push(`${label} ${hand} ${size} bar ${a.bar}: chord ${a.midi}:${r.fingers[a.id]} ${b.midi}:${r.fingers[b.id]}`);
        }
      }
      const prev = gs[gi - 1];
      if (!prev || (prev.length !== 1 && g.length !== 1)) return;
      // Compare the single note with the nearest end of the neighbouring chord (or single).
      // A single note inside the chord's range is a hand move, not a crossing: skip it.
      const single = g.length === 1 ? g[0]! : prev[0]!;
      const other = g.length === 1 ? prev : g;
      if (other.length > 1 && single.midi > other[0]!.midi && single.midi < other[other.length - 1]!.midi) return;
      const near = other.reduce((m, n) => (Math.abs(n.midi - single.midi) < Math.abs(m.midi - single.midi) ? n : m));
      const [first, second] = g.length === 1 ? [near, single] : [single, near];
      if (first.midi === second.midi) return;
      const fa = r.fingers[first.id]!, fb = r.fingers[second.id]!;
      const up = second.midi > first.midi;
      // A crossing: the finger moves against the direction of the hand while the pitch moves along it.
      const crossing = fa !== fb && (Math.sign(fb - fa) * dir !== (up ? 1 : -1));
      const thumbPass = (fa === 1 && fb >= 2 && fb <= 4) || (fb === 1 && fa >= 2 && fa <= 4);
      if (crossing && !thumbPass && !flagged(r, second.id, "crossing")) {
        bad.push(`${label} ${hand} ${size} bar ${second.bar}: ${first.midi}:${fa} -> ${second.midi}:${fb} unflagged crossing`);
      }
    });
  }
  return bad;
}

const pieceFiles = ["public/examples/minuet_in_g", "public/examples/moonlight_sonata_mvt1", "public/examples/chopin_nocturne_op9_2", "public/examples/clair_de_lune", "public/examples/octave_climb", "tests/fixtures/ode_to_joy",
  "tests/fixtures/bach_minuet_anh118", "tests/fixtures/burgmuller_arabesque_op100", "tests/fixtures/chopin_prelude_op28_4"];
function overPieces(check: (ns: Note[], res: ReturnType<typeof fingerScore>, size: HandSize, label: string) => string[]): string[] {
  const bad: string[] = [];
  for (const f of pieceFiles) {
    const score = parseMusicXML(readFileSync(`${f}.musicxml`, "utf8"));
    for (const lv of [1, 2, 3, 4] as LayerLevel[]) {
      const layer = makeLayer(score, lv, "both");
      for (const size of sizes) bad.push(...check(layer.notes, fingerScore(layer.notes, size), size, `${f.split("/").pop()} L${lv}`));
    }
  }
  return bad;
}

// Random groups of 1-4 notes, up to 16 semitones wide, in one hand, with extra weight on octaves.
const groupArb = fc.oneof(
  fc.tuple(fc.integer({ min: 30, max: 90 }), fc.array(fc.integer({ min: 1, max: 16 }), { maxLength: 3 })).map(([b, o]) => [...new Set([b, ...o.map((x) => b + x)])]),
  fc.integer({ min: 30, max: 90 }).map((b) => [b, b + 12]),
  fc.integer({ min: 30, max: 100 }).map((b) => [b]),
);
const randomNotes = (hand: Hand) => fc.array(groupArb, { minLength: 1, maxLength: 20 }).map((gs) => {
  const out: Note[] = [];
  gs.forEach((g, gi) => g.forEach((p, k) => out.push({ ...mk(`g${gi}_${k}`, hand, p, gi * 1680), bar: 1 + Math.floor(gi / 4) })));
  return out;
});
const randomArb = fc.tuple(handArb, sizeArb).chain(([h, s]) => randomNotes(h).map((ns) => [ns, h, s] as const));
const runRandom = (check: typeof spanViolations | typeof octaveViolations | typeof orderViolations) =>
  fc.assert(fc.property(randomArb, ([ns, h, s]) => {
    const res = fingerScore(ns, s);
    const bad = (check as typeof spanViolations)(ns, res, s, "random");
    if (bad.length) throw new Error(`${h}: ${bad.slice(0, 3).join(" | ")}`);
    return true;
  }), CFG);

describe("fingering PBT: physical limits (finger-span)", () => {
  it("P5: no finger pair spans more than its practical maximum unless flagged stretch or shift", () => {
    // Property (invariant): for every chord pair and every pair of consecutive single notes,
    // interval <= practical max of the finger pair for the hand size, or a stretch/shift flag.
    expect(overPieces(spanViolations).slice(0, 10)).toEqual([]);
    runRandom(spanViolations);
  });
  it("P6: an octave dyad is fingered 1-5 (1-4 also for a large hand)", () => {
    // Property (invariant): every two-note chord an octave apart uses fingers {1,5}, or {1,4} when large.
    expect(overPieces(octaveViolations).slice(0, 10)).toEqual([]);
    runRandom(octaveViolations);
  });
  it("P7: finger order follows pitch at the same time, and a reversed single-note move is a flagged crossing", () => {
    // Property (invariant): in chords, finger order follows the hand's direction; in a move to or
    // from a single note, a higher finger on a higher pitch (LH) is flagged crossing, unless it is
    // a thumb crossing with finger 2-4.
    expect(overPieces(orderViolations).slice(0, 10)).toEqual([]);
    runRandom(orderViolations);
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

describe("fingering PBT counterexamples (finger-span)", () => {
  it("octave G#1+G#2 in the left hand is 1-5 for small and medium, 1-5 or 1-4 for large", () => {
    // Moonlight bar 4 before the fix: large hand 5-3, small and medium hands 5-2 in bars 2-3.
    for (const size of sizes) {
      const ns = [mk("a", "L", 32, 0), mk("b", "L", 44, 0)];
      const f = [assignFingering(ns, "L", size).fingers.a!, assignFingering(ns, "L", size).fingers.b!];
      expect(f[1]).toBe(1);
      expect(size === "large" ? [4, 5] : [5]).toContain(f[0]);
    }
  });
  it("left hand chord then 56 and 61 does not put finger 5 above the thumb unflagged", () => {
    // Moonlight bar 5 before the fix: 52 on finger 1, then 56 and 61 on finger 5.
    for (const size of sizes) {
      const ns = [mk("a", "L", 37, 0), mk("b", "L", 44, 0), mk("c", "L", 49, 0), mk("d", "L", 52, 0),
        mk("e", "L", 56, 1680), mk("f", "L", 61, 3360)];
      const r = assignFingering(ns, "L", size);
      expect(orderViolations(ns, { L: r, R: r }, size, "bar5")).toEqual([]);
      expect(r.fingers.e === 5 && r.fingers.d === 1 && !flagged(r, "e", "crossing")).toBe(false);
    }
  });
});

// ---- P8-P10: melodic fingering (bugfix: fingering-melody-position) ----
describe("fingering PBT: melodic position (melody-position)", () => {
  it("P8: a leap of 5-7 semitones that starts a phrase puts the thumb and finger 5 on the leap", () => {
    // Property (invariant): the line starts with a leap of 5-7 semitones (up or down), every later
    // note lies inside the range of the leap, there are at most five distinct pitches, and the
    // thumb note (lowest for RH, highest for LH) is a white key. Then the lower note of the leap
    // has finger 1 and the upper finger 5 for RH, and the reverse for LH.
    const arb = fc.record({
      hand: handArb, size: sizeArb, lo: fc.integer({ min: 40, max: 80 }), leap: fc.integer({ min: 5, max: 7 }),
      up: fc.boolean(), inner: fc.uniqueArray(fc.integer({ min: 1, max: 6 }), { maxLength: 3 }),
      rest: fc.array(fc.nat(), { maxLength: 10 }),
    });
    fc.assert(fc.property(arb, ({ hand, size, lo, leap, up, inner, rest }) => {
      const hi = lo + leap;
      fc.pre(!isBlack(hand === "R" ? lo : hi));
      const pool = [lo, hi, ...inner.filter((o) => o < leap).map((o) => lo + o)];
      const ps = [up ? lo : hi, up ? hi : lo, ...rest.map((k) => pool[k % pool.length]!)];
      const ns = line(hand, ps);
      const r = assignFingering(ns, hand, size);
      const [fLo, fHi] = hand === "R" ? [1, 5] : [5, 1];
      return ns.every((n) => n.midi !== lo || r.fingers[n.id] === fLo) && ns.every((n) => n.midi !== hi || r.fingers[n.id] === fHi);
    }), CFG);
  });

  it("P9: a repeated neighbour-tone figure X-Y-X-Y never uses the thumb", () => {
    // Property (invariant): a line of 4-8 notes alternating between two pitches 1 or 2 semitones
    // apart has no note on finger 1, for either hand and every hand size.
    fc.assert(fc.property(handArb, sizeArb, fc.integer({ min: 40, max: 90 }), fc.integer({ min: 1, max: 2 }),
      fc.boolean(), fc.integer({ min: 4, max: 8 }), (hand, size, x, d, startHigh, len) => {
        const ps = Array.from({ length: len }, (_, i) => ((i % 2 === 0) === startHigh ? x + d : x));
        const ns = line(hand, ps);
        const r = assignFingering(ns, hand, size);
        return ns.every((n) => r.fingers[n.id] !== 1);
      }), CFG);
  });

  it("P10: where reach is not in question, small, medium and large hands give the same fingering", () => {
    // Property (invariant): for a line whose every move is a step of 0-2 semitones or a shift of
    // 13-19 semitones, the fingering does not depend on the hand size.
    const stepArb = fc.oneof({ weight: 5, arbitrary: fc.integer({ min: -2, max: 2 }) },
      { weight: 1, arbitrary: fc.constantFrom(13, -13, 15, -15, 17, -17, 19, -19) });
    fc.assert(fc.property(handArb, fc.integer({ min: 40, max: 80 }), fc.array(stepArb, { minLength: 1, maxLength: 16 }),
      (hand, start, steps) => {
        const ps = [start];
        for (const s of steps) ps.push(ps[ps.length - 1]! + s);
        fc.pre(ps.every((p) => p >= 24 && p <= 100)); // clamping would create a 12-semitone move, which is a reach question
        const ns = line(hand, ps);
        const [a, b, c] = sizes.map((sz) => fingersOf(ns, assignFingering(ns, hand, sz)));
        expect(b).toEqual(a);
        expect(c).toEqual(a);
        return true;
      }), CFG);
  });
});

describe("fingering PBT counterexamples (melody-position)", () => {
  const notesOf = (f: string, hand: Hand, bar: number) => {
    const layer = makeLayer(parseMusicXML(readFileSync(`public/examples/${f}.musicxml`, "utf8")), 4, "both");
    return { layer, ns: layer.notes.filter((n) => n.hand === hand && n.bar <= bar).sort((a, b) => a.start - b.start || a.midi - b.midi) };
  };
  it("Minuet in G, RH bar 1: D5 G4 A4 B4 C5 is 5 1 2 3 4 for every hand size", () => {
    const { layer, ns } = notesOf("minuet_in_g", "R", 1);
    for (const size of sizes) {
      const r = fingerScore(layer.notes, size).R;
      expect(ns.slice(0, 5).map((n) => `${n.midi}:${r.fingers[n.id]}`)).toEqual(["74:5", "67:1", "69:2", "71:3", "72:4"]);
    }
  });
  it("Nocturne, RH bar 1: G5 F5 G5 F5 does not use the thumb", () => {
    const { layer, ns } = notesOf("chopin_nocturne_op9_2", "R", 1);
    for (const size of sizes) {
      const r = fingerScore(layer.notes, size).R;
      expect(ns.slice(0, 4).map((n) => r.fingers[n.id]).filter((f) => f === 1)).toEqual([]);
    }
  });
  it("Nocturne: the bass note Eb2 gets finger 5 for every hand size", () => {
    const { layer, ns } = notesOf("chopin_nocturne_op9_2", "L", 1);
    for (const size of sizes) {
      const r = fingerScore(layer.notes, size).L;
      expect(ns.filter((n) => n.midi === 39).map((n) => r.fingers[n.id])).toEqual([5, 5]);
    }
  });
});
