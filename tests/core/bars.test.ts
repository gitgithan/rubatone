import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { PPQ } from "../../src/core/types";
import type { Bar, Hand, Note, Score } from "../../src/core/types";
import { repairBars, barReport, STANDARD_DURATIONS } from "../../src/core/bars";
import { parseMusicXML } from "../../src/core/score";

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

/** A bar "adds up" when its notes end exactly at the bar end and none start before the bar or end after it. */
const addsUp = (s: Score, b: Bar) => {
  const ns = s.notes.filter((n) => n.bar === b.number);
  return ns.length > 0 &&
    ns.every((n) => n.start >= b.start && n.start + n.duration <= b.start + b.expected) &&
    Math.max(...ns.map((n) => n.start + n.duration)) === b.start + b.expected;
};
const withStatus = (s: Score, status: Bar["status"]): Score => ({ ...s, bars: s.bars.map((b) => ({ ...b, status })) });
const arbNonStandard = fc.array(
  fc.record({
    expected: fc.constantFrom(3 * PPQ, 4 * PPQ),
    rh: fc.array(fc.integer({ min: 100, max: 5 * PPQ }), { minLength: 1, maxLength: 5 }),
    lh: fc.array(fc.integer({ min: 100, max: 5 * PPQ }), { minLength: 0, maxLength: 3 }),
  }), { minLength: 1, maxLength: 4 },
).map((bs) => mk(bs.map((b) => ({ expected: b.expected, notes: [...seq("R", b.rh, 60), ...seq("L", b.lh, 40)] }))));

describe("repairBars R1.2 properties", () => {
  // Property (F6): whatever the input status, every bar reported "repaired" adds up exactly (also with arbitrary durations).
  it("a repaired bar's notes add up exactly to the bar", () => {
    fc.assert(fc.property(fc.oneof(arbBars, arbNonStandard), fc.constantFrom<Bar["status"]>("ok", "needs-review"), (s, st) => {
      const r = repairBars(withStatus(s, st));
      for (const b of r.bars) if (b.status === "repaired") expect(addsUp(r, b)).toBe(true);
    }), cfg);
  });
  // Property (F7): a needs-review bar with one note too short and exactly one lengthening that fits is repaired to it.
  it("an under-full bar with exactly one plausible fix is repaired", () => {
    const arbOne = fc.record({ expected: fc.constantFrom(3 * PPQ, 4 * PPQ), have: fc.constantFrom(PPQ, 2 * PPQ, PPQ / 2) });
    fc.assert(fc.property(arbOne, ({ expected, have }) => {
      // a single note in a 3/4 or 4/4 bar: the only lengthening reaching the bar end is to `expected` itself
      // when expected is a standard duration (4 beats, 3 beats), so the fix is unique.
      const s = withStatus(mk([{ expected, notes: [["R", 60, 0, have]] }]), "needs-review");
      const r = repairBars(s);
      expect(r.bars[0]!.status).toBe("repaired");
      expect(r.notes).toHaveLength(1);
      expect(r.notes[0]!.duration).toBe(expected);
      expect(addsUp(r, r.bars[0]!)).toBe(true);
    }), cfg);
  });
  // Property (F7): an under-full needs-review bar with no unique fix is not claimed repaired and loses no notes.
  it("an under-full bar with several plausible fixes stays needs-review", () => {
    const s = withStatus(mk([{ expected: 4 * PPQ, notes: seq("R", [PPQ, PPQ]) }]), "needs-review");
    const r = repairBars(s);
    expect(r.bars[0]!.status).toBe("needs-review");
    expect(r.notes).toHaveLength(2);
  });
  // Property (idempotence, unchanged): bars that already add up are returned unchanged, whatever the neighbours do.
  it("bars that already add up are unchanged", () => {
    fc.assert(fc.property(arbFitting, (s) => {
      const r = repairBars(s);
      expect(r).toEqual(s);
      expect(repairBars(r)).toEqual(r);
    }), cfg);
  });
  // Property (idempotence): repairing twice equals repairing once, also for needs-review input and odd durations.
  it("is idempotent for needs-review input and odd durations", () => {
    fc.assert(fc.property(fc.oneof(arbBars, arbNonStandard), fc.constantFrom<Bar["status"]>("ok", "needs-review"), (s, st) => {
      const r = repairBars(withStatus(s, st));
      expect(repairBars(r)).toEqual(r);
    }), cfg);
  });
  // Property (F10): a short first bar (pickup) ends at the bar end, so the next bar's notes keep their offsets.
  it("places a pickup bar at the end of bar 1", () => {
    fc.assert(fc.property(fc.constantFrom(PPQ, PPQ / 2, 2 * PPQ), (len) => {
      const s = mk([{ expected: 4 * PPQ, notes: [["R", 60, 0, len]] }, { expected: 4 * PPQ, notes: [["R", 62, 0, 4 * PPQ]] }]);
      const r = repairBars(s);
      expect(r.bars[0]!.status).toBe("ok");
      expect(r.notes[0]!.start + r.notes[0]!.duration).toBe(4 * PPQ);
      expect(r.notes[0]!.duration).toBe(len);
      expect(r.notes[1]!.start).toBe(4 * PPQ);
    }), cfg);
  });
  // Property (F17): triplet quarter and sixteenth are standard durations.
  it("knows triplet durations", () => {
    expect(STANDARD_DURATIONS).toContain((2 * PPQ) / 3);
    expect(STANDARD_DURATIONS).toContain(PPQ / 12);
  });
});

describe("repairBars on parsed fixtures", () => {
  const dir = join(__dirname, "..", "fixtures");
  const files = readdirSync(dir).filter((f) => f.endsWith(".musicxml"));
  // Property: for every fixture, parse then repair never yields a "repaired" bar that does not add up,
  // never loses a note, and keeps bar starts as running sums of expected.
  it.each(files)("%s: no repaired bar fails to add up", (f) => {
    const parsed = parseMusicXML(readFileSync(join(dir, f), "utf8"));
    const r = repairBars(parsed);
    expect(r.notes).toHaveLength(parsed.notes.length);
    let sum = 0;
    for (const b of r.bars) {
      expect(b.start).toBe(sum);
      sum += b.expected;
      if (b.status === "repaired") expect(addsUp(r, b)).toBe(true);
    }
    expect(repairBars(r)).toEqual(r);
  });
  // Property: damaging a fixture's bar (halving one note) is either repaired exactly or flagged, never silently wrong.
  it.each(files)("%s: a damaged bar is repaired exactly or flagged", (f) => {
    const parsed = parseMusicXML(readFileSync(join(dir, f), "utf8"));
    const target = parsed.bars.find((b) => b.status === "ok" && b.written === b.expected && b.number > 1)!;
    const victim = parsed.notes.find((n) => n.bar === target.number && n.duration >= PPQ)!;
    const damaged: Score = {
      ...parsed,
      notes: parsed.notes.map((n) => (n === victim ? { ...n, duration: n.duration / 2 } : { ...n })),
      bars: parsed.bars.map((b) => (b === target ? { ...b, status: "needs-review" as const } : { ...b })),
    };
    const r = repairBars(damaged);
    const b = r.bars.find((x) => x.number === target.number)!;
    if (b.status === "repaired") expect(addsUp(r, b)).toBe(true);
    else expect(b.status).toBe("needs-review");
  });
});
