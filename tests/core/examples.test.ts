import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { barReport, repairBars } from "../../src/core/bars";
import { makeLayer } from "../../src/core/layers";

describe("fixture: Ode to Joy (our arrangement, no longer a demo piece)", () => {
  const s = parseMusicXML(readFileSync("tests/fixtures/ode_to_joy.musicxml", "utf8"));
  it("has 16 bars of 4/4 that all add up, both hands, at 96 bpm", () => {
    expect(s.bars).toHaveLength(16);
    expect(barReport(repairBars(s))).toMatchObject({ needsReview: 0, repaired: 0 });
    expect(s.notes.some((n) => n.hand === "L") && s.notes.some((n) => n.hand === "R")).toBe(true);
    expect(s.tempoBpm).toBe(96);
  });
  it("stays in five-finger C position with at most two notes at once per hand (Grade 1-3 level)", () => {
    const R = s.notes.filter((n) => n.hand === "R"), L = s.notes.filter((n) => n.hand === "L");
    expect(Math.min(...R.map((n) => n.midi))).toBe(60); expect(Math.max(...R.map((n) => n.midi))).toBe(67);
    expect(Math.min(...L.map((n) => n.midi))).toBe(48); expect(Math.max(...L.map((n) => n.midi))).toBe(55);
    for (const hand of [R, L]) for (const n of hand) expect(hand.filter((m) => m.start === n.start).length).toBeLessThanOrEqual(2);
  });
  it("layers grow from the tune alone to the full arrangement", () => {
    const counts = ([1, 2, 3, 4] as const).map((l) => makeLayer(s, l, "both").notes.length);
    for (let i = 1; i < 4; i++) expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]!);
    expect(makeLayer(s, 1, "R").notes.length).toBe(s.notes.filter((n) => n.hand === "R").length);
  });
});

describe("demo openings: one piece per era", () => {
  for (const [file, bars, beats, beatType, fifths, notes] of [["minuet_in_g", 8, 3, 4, 1, 49], ["moonlight_sonata_mvt1", 6, 2, 2, 4, 95], ["chopin_nocturne_op9_2", 4, 12, 8, -3, 124], ["clair_de_lune", 5, 9, 8, -5, 46]] as const) {
    it(`${file}: about 20 seconds, every bar adds up, both hands, key and metre as published`, () => {
      const s = parseMusicXML(readFileSync(`public/examples/${file}.musicxml`, "utf8"));
      expect(s.bars).toHaveLength(bars);
      expect(s.notes).toHaveLength(notes);
      expect(s.timeSignature).toEqual({ beats, beatType });
      expect(s.keyFifths).toBe(fifths);
      expect(barReport(s)).toMatchObject({ needsReview: 0 });
      const seconds = (s.bars.reduce((a, b) => a + b.expected, 0) / 1680) * 60 / s.tempoBpm;
      expect(seconds).toBeGreaterThan(18); expect(seconds).toBeLessThan(27);
      expect(new Set(s.notes.map((n) => n.hand)).size).toBe(2);
    });
  }
});
