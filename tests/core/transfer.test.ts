import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { parseMusicXML } from "../../src/core/score";
import { makeLayer } from "../../src/core/layers";
import { fingerPiece, forNotes } from "../../src/core/transfer";
import type { HandSize, LayerLevel } from "../../src/core/types";

const PIECES = ["minuet_in_g", "moonlight_sonata_mvt1", "chopin_nocturne_op9_2", "clair_de_lune", "octave_climb"];
const scores = Object.fromEntries(PIECES.map((p) => [p, parseMusicXML(readFileSync(`public/examples/${p}.musicxml`, "utf8"))]));
const cfg = { numRuns: 24, seed: 20261204 };

describe("fingering transfers between layers", () => {
  it("regression (shrunk by fast-check): Chopin layer 3, small hand, gives every kept note a finger", () => {
    const full = parseMusicXML(readFileSync("tests/fixtures/chopin_prelude_op28_4.musicxml", "utf8")), layer = makeLayer(full, 3, "both");
    const shown = forNotes(fingerPiece(full, "small"), layer.notes, "small");
    expect(layer.notes.every((n) => shown.fingers[n.id]! >= 1 && shown.fingers[n.id]! <= 5)).toBe(true);
  });

  it("property: every note a layer keeps has the same finger it has in the full score", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.constantFrom<LayerLevel>(1, 2, 3), fc.constantFrom<HandSize>("small", "medium", "large"), (p, lvl, size) => {
      const full = scores[p]!, piece = fingerPiece(full, size);
      const layer = makeLayer(full, lvl, "both"), shown = forNotes(piece, layer.notes);
      for (const n of layer.notes) {
        expect(shown.fingers[n.id]).toBeGreaterThanOrEqual(1);
        // A note fingered in the full score keeps that finger in the layer.
        if (piece.fingers[n.id] !== undefined) expect(shown.fingers[n.id]).toBe(piece.fingers[n.id]);
      }
    }), cfg);
  });

  it("property: an override made on any layer is the finger in every layer that shows the note", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.nat(), fc.integer({ min: 1, max: 5 }), (p, pick, f) => {
      const full = scores[p]!, l1 = makeLayer(full, 1, "both"), n = l1.notes[pick % l1.notes.length]!;
      const piece = fingerPiece(full, "medium", { [n.id]: f });
      for (const lvl of [1, 2, 3, 4] as const) {
        const shown = forNotes(piece, makeLayer(full, lvl, "both").notes);
        if (n.id in shown.fingers) expect(shown.fingers[n.id]).toBe(f);
      }
    }), cfg);
  });

  it("property: a bar range shows the same fingers as the whole piece", () => {
    fc.assert(fc.property(fc.constantFrom(...PIECES), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 6 }), (p, from, len) => {
      const full = scores[p]!, piece = fingerPiece(full, "medium");
      const notes = full.notes.filter((n) => n.bar >= from && n.bar <= from + len);
      const shown = forNotes(piece, notes);
      for (const n of notes) expect(shown.fingers[n.id]).toBe(piece.fingers[n.id]);
      expect(shown.flags.every((fl) => notes.some((n) => n.id === fl.noteId))).toBe(true);
    }), cfg);
  });
});
