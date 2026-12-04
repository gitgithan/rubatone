import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { repairBars } from "../../src/core/bars";
import { makeLayer } from "../../src/core/layers";
import { fingerScore } from "../../src/core/fingering";
import { exportXML, MASKED_COLOR } from "../../src/core/notation";
import type { Hand, LayerLevel } from "../../src/core/types";

const PIECES = ["minuet_in_g", "moonlight_sonata_mvt1", "chopin_nocturne_op9_2", "clair_de_lune", "octave_climb"]
  .map((f) => repairBars(parseMusicXML(readFileSync(`public/examples/${f}.musicxml`, "utf8"), f)));
const key = (n: { hand: Hand; midi: number; start: number; duration: number }) => `${n.hand}${n.midi}@${n.start}+${n.duration}`;

describe("export: a printable easier score with fingering", () => {
  it("property: the export holds exactly the practised notes, each with its finger, in ink, with the title", () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: PIECES.length - 1 }), fc.constantFrom<LayerLevel>(1, 2, 3, 4),
      fc.constantFrom<"both" | Hand>("both", "L", "R"), fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 7 }),
      fc.constantFrom("small", "medium", "large" as const),
      (pi, level, hands, a, len, size) => {
        const score = PIECES[pi]!, last = score.bars.length;
        const from = Math.min(a, last), to = Math.min(last, from + len);
        const layer = makeLayer(score, level, "both");
        const notes = layer.notes.filter((n) => n.bar >= from && n.bar <= to && (hands === "both" || n.hand === hands));
        fc.pre(notes.length > 0);
        const r = fingerScore(notes, size), fingers = { ...r.L.fingers, ...r.R.fingers };
        const xml = exportXML(score, notes, fingers, "Test & <title>", "Layer 2 · medium hand");
        // Reads back as the same notes, measured from the first exported bar.
        const back = parseMusicXML(xml);
        const t0 = Math.min(...score.bars.filter((b) => b.number >= Math.min(...notes.map((n) => n.bar))).map((b) => b.start));
        expect(back.notes.map(key).sort()).toEqual(notes.map((n) => key({ ...n, start: n.start - t0 })).sort());
        expect(back.title).toBe("Test & <title>");
        // Every note with a finger has it printed; nothing is greyed out or coloured.
        const printed = (xml.match(/<fingering /g) ?? []).length;
        expect(printed).toBe(notes.filter((n) => fingers[n.id]).length);
        expect(xml).not.toContain(MASKED_COLOR);
        expect(xml).not.toMatch(/color="/);
      }), { numRuns: 120, seed: 20261205 });
  });
});
