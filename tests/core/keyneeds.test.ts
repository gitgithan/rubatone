import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { addSeen, assessKeyboard, keyCombos } from "../../src/core/keyneeds";
import { GAME_KEYS, keyFor } from "../../src/core/keymap";
import type { Note } from "../../src/core/types";

const note = (id: string, hand: "L" | "R", start: number, duration: number): Note => ({ id, hand, midi: 60, start, duration, bar: 1 + Math.floor(start / 4), voice: 1 });
const arbNotes = fc.array(fc.record({ hand: fc.constantFrom<"L" | "R">("L", "R"), start: fc.integer({ min: 0, max: 20 }), duration: fc.integer({ min: 1, max: 6 }), finger: fc.integer({ min: 1, max: 5 }) }), { maxLength: 25 })
  .map((xs) => ({ notes: xs.map((x, i) => note("n" + i, x.hand, x.start, x.duration)), fingers: Object.fromEntries(xs.map((x, i) => ["n" + i, x.finger])) }));

describe("keyboard needs (R5.7)", () => {
  it("property: every moment's held keys are covered by a combo, and every combo has 2+ distinct sorted game keys", () => {
    fc.assert(fc.property(arbNotes, ({ notes, fingers }) => {
      const combos = keyCombos(notes, fingers);
      for (const c of combos) {
        expect(c.keys.length).toBeGreaterThanOrEqual(2);
        expect(new Set(c.keys).size).toBe(c.keys.length);
        expect([...c.keys].sort()).toEqual(c.keys);
        expect(c.keys.every((k) => GAME_KEYS.includes(k))).toBe(true);
      }
      for (const n of notes) {
        const keys = [...new Set(notes.filter((m) => m.start <= n.start && n.start < m.start + m.duration).map((m) => keyFor(m.hand, fingers[m.id]!)))].sort();
        if (keys.length >= 2) expect(combos.some((c) => c.keys.join() === keys.join())).toBe(true);
      }
    }), { numRuns: 300, seed: 20261205 });
  });

  it("property: a keyboard that registered all nine keys together leaves nothing untested; an unchecked keyboard leaves everything untested", () => {
    fc.assert(fc.property(arbNotes, ({ notes, fingers }) => {
      const combos = keyCombos(notes, fingers);
      const all = assessKeyboard(combos, { max: 9, sets: [[...GAME_KEYS].sort()] });
      expect(all.untested).toEqual([]);
      expect(all.overMax).toBe(false);
      expect(assessKeyboard(combos, null).untested).toEqual(combos);
    }), { numRuns: 200, seed: 20261205 });
  });

  it("property: seen sets stay maximal (none inside another) and any recorded set is covered", () => {
    fc.assert(fc.property(fc.array(fc.subarray(GAME_KEYS), { maxLength: 30 }), (downs) => {
      let sets: string[][] = [];
      for (const d of downs) sets = addSeen(sets, d);
      for (const a of sets) for (const b of sets) if (a !== b) expect(a.every((k) => b.includes(k))).toBe(false);
      for (const d of downs) if (d.length >= 2) expect(sets.some((s) => d.every((k) => s.includes(k)))).toBe(true);
    }), { numRuns: 300, seed: 20261205 });
  });

  it("a passage needing more keys than ever registered is over the limit", () => {
    const notes = [note("a", "L", 0, 4), note("b", "L", 0, 4), note("c", "R", 0, 4)];
    const fit = assessKeyboard(keyCombos(notes, { a: 5, b: 3, c: 2 }), { max: 2, sets: [["KeyA", "KeyD"]] });
    expect(fit.maxNeeded).toBe(3);
    expect(fit.overMax).toBe(true);
    expect(fit.untested.map((c) => c.keys)).toEqual([["KeyA", "KeyD", "KeyJ"]]);
  });
});
