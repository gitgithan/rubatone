import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { makeLayer, layerStats, layerDiff } from "../../src/core/layers";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { PPQ, type LayerLevel, type Note, type Score } from "../../src/core/types";

const BAR = 4 * PPQ;
const STEP = PPQ / 2;
const LEVELS: LayerLevel[] = [1, 2, 3, 4];
const cfg = { numRuns: 200, seed: 20261204 };

const noteSpec = fc.record({
  bar: fc.integer({ min: 1, max: 4 }),
  hand: fc.constantFrom("L" as const, "R" as const),
  slot: fc.integer({ min: 0, max: 7 }),
  len: fc.integer({ min: 1, max: 8 }),
  midis: fc.array(fc.integer({ min: 24, max: 96 }), { minLength: 1, maxLength: 5 }),
});

const scoreArb: fc.Arbitrary<Score> = fc.array(noteSpec, { maxLength: 30 }).map((specs) => {
  const notes: Note[] = [];
  let k = 0;
  for (const s of specs) {
    const start = (s.bar - 1) * BAR + s.slot * STEP;
    const end = Math.min(start + s.len * STEP, s.bar * BAR);
    for (const m of s.midis) notes.push({ id: `n${k++}`, hand: s.hand, midi: m, start, duration: end - start, bar: s.bar, voice: 1 });
  }
  notes.sort((a, b) => a.start - b.start);
  return {
    title: "t", timeSignature: { beats: 4, beatType: 4 }, keyFifths: 0, tempoBpm: 90, notes,
    bars: [1, 2, 3, 4].map((n) => ({ number: n, start: (n - 1) * BAR, expected: BAR, written: BAR, status: "ok" as const })),
  };
});

const ids = (s: Score) => new Set(s.notes.map((n) => n.id));

describe("layers properties", () => {
  it("each level's ids are a subset of the next level's ids", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      for (const lv of [1, 2, 3] as const) {
        const next = ids(makeLayer(s, (lv + 1) as LayerLevel));
        for (const id of ids(makeLayer(s, lv))) if (!next.has(id)) return false;
      }
      return true;
    }), cfg);
  });

  it("level 4 equals the input notes exactly", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      expect(makeLayer(s, 4).notes).toEqual(s.notes);
    }), cfg);
  });

  it("bars, time signature, key and tempo are unchanged at every level", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      for (const lv of LEVELS) {
        const o = makeLayer(s, lv);
        expect(o.bars).toEqual(s.bars);
        expect(o.timeSignature).toEqual(s.timeSignature);
        expect(o.keyFifths).toBe(s.keyFifths);
        expect(o.tempoBpm).toBe(s.tempoBpm);
      }
    }), cfg);
  });

  it("levels 1 and 2 sound at most one note per hand at any tick", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      for (const lv of [1, 2] as const) {
        const notes = makeLayer(s, lv).notes;
        for (const h of ["L", "R"] as const) {
          const hn = notes.filter((n) => n.hand === h);
          for (const a of hn) for (const b of hn) {
            if (a !== b && a.start < b.start + b.duration && b.start < a.start + a.duration) return false;
          }
        }
      }
      return true;
    }), cfg);
  });

  it("no note at any level extends past the end of its bar", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      for (const lv of LEVELS) for (const n of makeLayer(s, lv).notes) {
        if (n.duration <= 0 || n.start + n.duration > n.bar * BAR) return false;
      }
      return true;
    }), cfg);
  });

  it("every kept note's (hand, onset, midi) exists in the input", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      const key = (n: Note) => `${n.hand}|${n.start}|${n.midi}`;
      const src = new Set(s.notes.map(key));
      return LEVELS.every((lv) => makeLayer(s, lv).notes.every((n) => src.has(key(n))));
    }), cfg);
  });

  it("hand filter removes the other hand entirely", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      return LEVELS.every((lv) => makeLayer(s, lv, "R").notes.every((n) => n.hand === "R")
        && makeLayer(s, lv, "L").notes.every((n) => n.hand === "L"));
    }), cfg);
  });

  it("level 3 keeps at most 3 notes per hand per onset", () => {
    fc.assert(fc.property(scoreArb, (s) => {
      const c = new Map<string, number>();
      for (const n of makeLayer(s, 3).notes) c.set(`${n.hand}${n.start}`, (c.get(`${n.hand}${n.start}`) ?? 0) + 1);
      return [...c.values()].every((v) => v <= 3);
    }), cfg);
  });
});

describe("layers examples", () => {
  const mk = (id: string, midi: number, start: number, duration: number, bar = 1): Note =>
    ({ id, hand: "L", midi, start, duration, bar, voice: 1 });
  const base: Score = {
    title: "x", timeSignature: { beats: 4, beatType: 4 }, keyFifths: 0, tempoBpm: 80,
    bars: [{ number: 1, start: 0, expected: BAR, written: BAR, status: "ok" }],
    notes: [mk("c2", 36, 0, PPQ), mk("g2", 43, 0, PPQ), mk("c3", 48, 0, PPQ), mk("e3", 52, 2 * PPQ, PPQ)],
  };

  it("level 1 keeps C2 on beat one and lengthens it to the bar end", () => {
    const out = makeLayer(base, 1).notes;
    expect(out).toEqual([{ ...mk("c2", 36, 0, BAR) }]);
  });

  it("level 2 keeps the lowest note at each LH onset, clipped", () => {
    const out = makeLayer(base, 2).notes;
    expect(out.map((n) => [n.id, n.duration])).toEqual([["c2", PPQ], ["e3", PPQ]]);
  });

  it("layerStats counts per hand and level", () => {
    const st = layerStats(base);
    expect(st.levels[4]).toEqual({ L: 4, R: 0, total: 4 });
    expect(st.levels[1].total).toBe(1);
  });
});

describe("layer diff (R9.5)", () => {
  const PIECES = ["minuet_in_g", "moonlight_sonata_mvt1", "chopin_nocturne_op9_2", "clair_de_lune", "octave_climb"];
  it("property: the layer below plus the added notes is exactly this layer, and per-bar counts sum to the total", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.constantFrom<LayerLevel>(2, 3, 4), fc.constantFrom<"both" | "L" | "R">("both", "L", "R"), (p, lvl, hands) => {
      const s = parseMusicXML(readFileSync(`public/examples/${p}.musicxml`, "utf8"));
      const d = layerDiff(s, lvl, hands);
      const below = makeLayer(s, (lvl - 1) as LayerLevel, hands).notes.map((n) => n.id);
      const here = makeLayer(s, lvl, hands).notes.map((n) => n.id).sort();
      expect([...below, ...d.added.map((n) => n.id)].sort()).toEqual(here);
      expect(d.byBar.reduce((a, b) => a + b.added, 0)).toBe(d.added.length);
    }), { numRuns: 27, seed: 20261204 });
  });
  it("layer 1 has nothing below it", () => {
    const s = parseMusicXML(readFileSync("public/examples/minuet_in_g.musicxml", "utf8"));
    expect(layerDiff(s, 1, "both").added).toEqual([]);
  });
});
