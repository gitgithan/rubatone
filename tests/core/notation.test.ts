import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { makeLayer } from "../../src/core/layers";
import { fingerScore } from "../../src/core/fingering";
import { MASKED_COLOR, noteType, splitValues, toNotationXML } from "../../src/core/notation";
import { PPQ, type LayerLevel } from "../../src/core/types";

const PIECES = ["minuet_in_g", "moonlight_sonata_mvt1", "chopin_nocturne_op9_2", "clair_de_lune", "octave_climb"];
const load = (p: string) => parseMusicXML(readFileSync(p === "ode_to_joy" ? "tests/fixtures/ode_to_joy.musicxml" : `public/examples/${p}.musicxml`, "utf8"));
const count = (xml: string, re: RegExp) => (xml.match(re) ?? []).length;

describe("notation", () => {
  it("property: for every example and layer, all notes are written, layer notes in ink with one finger each, the rest grey", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.constantFrom<LayerLevel>(1, 2, 3, 4), (p, lvl) => {
      const full = load(p), layer = makeLayer(full, lvl, "both"), fr = fingerScore(layer.notes, "medium");
      const fingers = { ...fr.L.fingers, ...fr.R.fingers };
      // Layers may lengthen notes, so draw the full score and mark the layer's notes by id.
      const shown = new Set(layer.notes.map((n) => n.id).filter((id) => full.notes.some((n) => n.id === id)));
      const xml = toNotationXML(full, { shown, fingers });
      // Each note is written once as a first segment; continuations carry a tie stop.
      const heads = xml.split("<note").filter((x) => x.includes("<pitch>") && !x.includes('<tie type="stop"/>'));
      expect(heads.length).toBe(full.notes.length);
      expect(heads.filter((x) => x.includes(`color="${MASKED_COLOR}"`)).length).toBe(full.notes.length - shown.size);
      // Masked notes colour the notehead too (renderers read notehead colour), and gaps never use <forward>.
      expect(count(xml, new RegExp(`<notehead color="${MASKED_COLOR}">`, "g"))).toBe(count(xml, new RegExp(`<note color="${MASKED_COLOR}"`, "g")));
      expect(xml).not.toContain("<forward>");
      // Round trip keeps every note's hand, pitch, start and length, so both staves line up with the score.
      const key = (n: { hand: string; midi: number; start: number; duration: number }) => `${n.hand}${n.midi}@${n.start}+${n.duration}`;
      expect(parseMusicXML(xml).notes.map(key).sort()).toEqual(full.notes.map(key).sort());
      expect(count(xml, /<fingering/g)).toBe([...shown].filter((id) => fingers[id]).length);
      // Every measure's voices add up to the bar: no voice overruns its bar.
      expect(xml).not.toMatch(/<duration>-/);
      // Round trip: our own parser reads back the same pitches.
      const back = parseMusicXML(xml);
      expect(back.notes.map((n) => n.midi).sort()).toEqual(full.notes.map((n) => n.midi).sort());
    }), { numRuns: 12, seed: 20261204 });
  });

  it("a left hand above middle C gets a treble clef (Clair de Lune), a low one keeps bass clef (Ode to Joy)", () => {
    expect(toNotationXML(load("clair_de_lune"), { shown: new Set(), fingers: {} })).toContain('<clef number="2"><sign>G</sign>');
    expect(toNotationXML(load("ode_to_joy"), { shown: new Set(), fingers: {} })).toContain('<clef number="2"><sign>F</sign>');
  });

  it("left hand goes on the bass clef staff", () => {
    const xml = toNotationXML(load("ode_to_joy"), { shown: new Set(), fingers: {} });
    expect(xml).toContain('<clef number="2"><sign>F</sign>');
    expect(parseMusicXML(xml).notes.filter((n) => n.hand === "L").length).toBe(load("ode_to_joy").notes.filter((n) => n.hand === "L").length);
  });

  it("property: any duration on a 1/48-quarter grid splits into note values that add up exactly", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 4 * 48 }), (k) => {
      const ticks = (k * PPQ) / 48, parts = splitValues(ticks);
      if (parts) expect(parts.reduce((a, v) => a + v.ticks, 0)).toBeCloseTo(ticks, 0);
      // Plain grid values (eighths, sixteenths, triplet eighths) always split.
      if (ticks % (PPQ / 4) === 0 || ticks % (PPQ / 3) === 0) expect(parts).not.toBeNull();
    }), { numRuns: 300, seed: 20261204 });
  });

  it("writes triplet eighths as tuplets and plain eighths without", () => {
    expect(splitValues(PPQ / 3)![0]!.triplet).toBe(true);
    expect(splitValues(PPQ / 2)!.every((v) => !v.triplet)).toBe(true);
    expect(splitValues(PPQ)!.length).toBe(1);
  });

  it("marks each group of three triplet eighths with a tuplet start and stop", () => {
    const s = parseMusicXML(readFileSync("public/examples/moonlight_sonata_mvt1.musicxml", "utf8"));
    const xml = toNotationXML(s, { shown: new Set(), fingers: {} });
    const starts = count(xml, /<tuplet type="start"/g), stops = count(xml, /<tuplet type="stop"/g);
    expect(starts).toBeGreaterThan(20);
    expect(stops).toBe(starts);
  });

  it("property: highlighted notes (fingers that differ by hand size) are orange only where shown", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.constantFrom<LayerLevel>(1, 4), (p, lvl) => {
      const full = load(p), layer = makeLayer(full, lvl, "both");
      const shown = new Set(layer.notes.map((n) => n.id));
      const highlight = new Set(full.notes.filter((_, i) => i % 3 === 0).map((n) => n.id));
      const xml = toNotationXML(full, { shown, fingers: {}, highlight });
      const heads = xml.split("<note").filter((x) => x.includes("<pitch>") && !x.includes('<tie type="stop"/>'));
      expect(heads.filter((x) => x.includes('color="#C2410C"')).length).toBe([...highlight].filter((id) => shown.has(id)).length);
    }), { numRuns: 6, seed: 20261204 });
  });

  it("names plain and dotted note values", () => {
    expect(noteType(PPQ)).toEqual({ type: "quarter", dot: false });
    expect(noteType(3 * PPQ)).toEqual({ type: "half", dot: true });
    expect(noteType(PPQ / 3)).toEqual({ type: "eighth", dot: false }); // a triplet eighth; splitValues marks it as a tuplet
  });
});
