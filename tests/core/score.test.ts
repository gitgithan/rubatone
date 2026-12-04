import { describe, it, expect } from "vitest";
import fc from "fast-check";
// @ts-ignore no @types/node in this project; vitest runs on node
import { readFileSync } from "node:fs";
// @ts-ignore
import { join } from "node:path";
declare const __dirname: string;
import { PPQ } from "../../src/core/types";
import type { Note, Score } from "../../src/core/types";
import { parseMusicXML, toMusicXML, concatScores, ScoreParseError } from "../../src/core/score";

const FX = join(__dirname, "..", "fixtures");
const cfg = { numRuns: 100, seed: 20261204 };

describe("fixtures", () => {
  for (const name of ["bach_minuet_anh118", "burgmuller_arabesque_op100", "chopin_prelude_op28_4"]) {
    it(`parses ${name}`, () => {
      const s = parseMusicXML(readFileSync(join(FX, name + ".musicxml"), "utf8"));
      const ok = s.bars.filter((b) => b.status === "ok").length;
      console.log(`${name}: notes=${s.notes.length} bars=${s.bars.length} ok=${ok} (${Math.round((100 * ok) / s.bars.length)}%)`);
      expect(s.notes.length).toBeGreaterThan(100);
      expect(s.notes.every((n) => n.duration > 0)).toBe(true);
      expect(new Set(s.notes.map((n) => n.hand))).toEqual(new Set(["L", "R"]));
      for (let i = 1; i < s.notes.length; i++) {
        const a = s.notes[i - 1]!, b = s.notes[i]!;
        expect(a.start <= b.start).toBe(true);
      }
      expect(s.bars.length).toBeGreaterThanOrEqual(16);
      expect(ok / s.bars.length).toBeGreaterThanOrEqual(0.8);
    });
  }
});

const DURS = [PPQ / 4, PPQ / 2, PPQ, 2 * PPQ];

// Build one hand's bar: sequential non-overlapping notes filling part of a 4/4 bar.
const handBar = (hand: "L" | "R", bar: number, barStart: number) =>
  fc.array(fc.tuple(fc.constantFrom(...DURS), fc.integer({ min: 21, max: 108 }), fc.boolean()), { maxLength: 8 }).map((items) => {
    const notes: Omit<Note, "id">[] = [];
    let t = 0;
    for (const [d, midi, rest] of items) {
      if (t + d > 4 * PPQ) break;
      if (!rest) notes.push({ hand, midi, start: barStart + t, duration: d, bar, voice: 1 });
      t += d;
    }
    return notes;
  });

const scoreArb: fc.Arbitrary<Score> = fc.integer({ min: 1, max: 5 }).chain((nBars) =>
  fc.tuple(...Array.from({ length: nBars }, (_, i) => fc.tuple(handBar("R", i + 1, i * 4 * PPQ), handBar("L", i + 1, i * 4 * PPQ)))).map((bars) => {
    const notes = bars.flat(2).map((n, i) => ({ ...n, id: `n${i}` }));
    return {
      title: "t", timeSignature: { beats: 4, beatType: 4 }, keyFifths: 0, tempoBpm: 90, notes,
      bars: bars.map((_, i) => ({ number: i + 1, start: i * 4 * PPQ, expected: 4 * PPQ, written: 4 * PPQ, status: "ok" as const })),
    };
  }),
);

const key = (n: Note) => `${n.hand}|${n.midi}|${n.start}|${n.duration}`;

describe("properties", () => {
  // Property: round trip. parse(write(s)) preserves the multiset of (hand, midi, start, duration).
  it("round trips through MusicXML", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      const back = parseMusicXML(toMusicXML(s));
      expect(back.notes.map(key).sort()).toEqual(s.notes.map(key).sort());
      expect(back.bars.length).toBe(s.bars.length);
    }), cfg);
  });

  // Property: no crash on arbitrary input; only ScoreParseError escapes.
  it("arbitrary strings only throw ScoreParseError", () => {
    fc.assert(fc.property(fc.string(), (str) => {
      try { parseMusicXML(str); } catch (e) { expect(e).toBeInstanceOf(ScoreParseError); }
    }), cfg);
    fc.assert(fc.property(fc.string({ unit: "binary" }), (str) => {
      try { parseMusicXML(`<score-partwise><part><measure>${str}</measure></part></score-partwise>`); } catch (e) { expect(e).toBeInstanceOf(ScoreParseError); }
    }), cfg);
  });

  // Property: concat keeps bar count additive and notes in non-decreasing order.
  it("concatScores sums bars and keeps order", () => {
    fc.assert(fc.property(scoreArb, scoreArb, (a, b) => {
      const c = concatScores([a, b]);
      expect(c.bars.length).toBe(a.bars.length + b.bars.length);
      expect(c.notes.length).toBe(a.notes.length + b.notes.length);
      for (let i = 1; i < c.notes.length; i++) expect(c.notes[i - 1]!.start <= c.notes[i]!.start).toBe(true);
      expect(c.bars.map((x) => x.number)).toEqual(c.bars.map((_, i) => i + 1));
    }), cfg);
  });
});

describe("edge cases", () => {
  const wrap = (m: string) => `<score-partwise><part><measure number="1"><attributes><divisions>1</divisions></attributes>${m}</measure></part></score-partwise>`;
  const note = (step: string, d: number, extra = "") => `<note>${extra}<pitch><step>${step}</step><octave>4</octave></pitch><duration>${d}</duration></note>`;
  it("merges ties, skips grace notes, shares chord starts", () => {
    const s = parseMusicXML(wrap(
      note("C", 1, `<tie type="start"/>`) + note("C", 1, `<tie type="stop"/>`) +
      `<note><grace/><pitch><step>D</step><octave>4</octave></pitch></note>` + note("E", 2) + note("G", 2, "<chord/>")));
    expect(s.notes.map((n) => [n.midi, n.start, n.duration])).toEqual([[60, 0, 2 * PPQ], [64, 2 * PPQ, 2 * PPQ], [67, 2 * PPQ, 2 * PPQ]]);
  });
});

describe("ties across barlines (bugfix: score-tie-across-barline)", () => {
  // Property: a note split anywhere into tied pieces, including over barlines, reads back as one note of the full length.
  it("property: a long tied note reads back as one note", async () => {
    const { toNotationXML } = await import("../../src/core/notation");
    const { PPQ } = await import("../../src/core/types");
    const fc = (await import("fast-check")).default;
    fc.assert(fc.property(fc.integer({ min: 0, max: 15 }), fc.integer({ min: 1, max: 40 }), fc.integer({ min: 48, max: 84 }), (startQ8, lenQ8, midi) => {
      const bar = 4 * PPQ, start = (startQ8 * PPQ) / 2, duration = (lenQ8 * PPQ) / 2, bars = Math.ceil((start + duration) / bar);
      const score = { title: "t", timeSignature: { beats: 4, beatType: 4 }, keyFifths: 0, tempoBpm: 90,
        notes: [{ id: "a", hand: "R" as const, midi, start, duration, bar: Math.floor(start / bar) + 1, voice: 1 }],
        bars: Array.from({ length: bars }, (_, i) => ({ number: i + 1, start: i * bar, expected: bar, written: bar, status: "ok" as const })) };
      const back = parseMusicXML(toNotationXML(score, { shown: new Set(["a"]), fingers: {} }));
      expect(back.notes).toHaveLength(1);
      expect(back.notes[0]).toMatchObject({ midi, start, duration });
    }), { numRuns: 200, seed: 20261204 });
  });
});
