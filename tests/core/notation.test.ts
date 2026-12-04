import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { makeLayer } from "../../src/core/layers";
import { fingerScore } from "../../src/core/fingering";
import { MASKED_COLOR, noteType, toNotationXML } from "../../src/core/notation";
import { PPQ, type LayerLevel } from "../../src/core/types";

const PIECES = ["bach_minuet_anh118", "burgmuller_arabesque_op100", "chopin_prelude_op28_4"];
const load = (p: string) => parseMusicXML(readFileSync(`public/examples/${p}.musicxml`, "utf8"));
const count = (xml: string, re: RegExp) => (xml.match(re) ?? []).length;

describe("notation", () => {
  it("property: for every example and layer, all notes are written, layer notes in ink with one finger each, the rest grey", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.constantFrom<LayerLevel>(1, 2, 3, 4), (p, lvl) => {
      const full = load(p), layer = makeLayer(full, lvl, "both"), fr = fingerScore(layer.notes, "medium");
      const fingers = { ...fr.L.fingers, ...fr.R.fingers };
      // Layers may lengthen notes, so draw the full score and mark the layer's notes by id.
      const shown = new Set(layer.notes.map((n) => n.id).filter((id) => full.notes.some((n) => n.id === id)));
      const xml = toNotationXML(full, { shown, fingers });
      expect(count(xml, /<pitch>/g)).toBe(full.notes.length);
      expect(count(xml, new RegExp(`color="${MASKED_COLOR}"`, "g"))).toBe(full.notes.length - shown.size);
      expect(count(xml, /<fingering/g)).toBe([...shown].filter((id) => fingers[id]).length);
      // Round trip: our own parser reads back the same pitches.
      const back = parseMusicXML(xml);
      expect(back.notes.map((n) => n.midi).sort()).toEqual(full.notes.map((n) => n.midi).sort());
    }), { numRuns: 12, seed: 20261204 });
  });

  it("left hand goes on the bass clef staff", () => {
    const xml = toNotationXML(load("bach_minuet_anh118"), { shown: new Set(), fingers: {} });
    expect(xml).toContain('<clef number="2"><sign>F</sign>');
    expect(parseMusicXML(xml).notes.filter((n) => n.hand === "L").length).toBe(load("bach_minuet_anh118").notes.filter((n) => n.hand === "L").length);
  });

  it("names plain and dotted note values", () => {
    expect(noteType(PPQ)).toEqual({ type: "quarter", dot: false });
    expect(noteType(3 * PPQ)).toEqual({ type: "half", dot: true });
    expect(noteType(PPQ / 3)).toBeNull();
  });
});
