import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { MIN_RECORDED, initialRollover, pinnedComplete, press, release, releaseAll, type RolloverState } from "../../src/core/rollover";
import { GAME_KEYS, KEYMAP, keyFor } from "../../src/core/keymap";

const cfg = { numRuns: 300, seed: 20261204 };
const codes = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL", "Semicolon", "Space", "Quote", "KeyV", "KeyN"];
type Ev = { up: boolean; code: string };
const evs = fc.array(fc.record({ up: fc.boolean(), code: fc.constantFrom(...codes) }), { maxLength: 80 });
const run = (es: Ev[], pins: string[] = []) => {
  const trace: RolloverState[] = [];
  let s = initialRollover();
  for (const e of es) { s = e.up ? release(s, e.code) : press(s, e.code, pins); trace.push(s); }
  return trace;
};
const sub = (a: string[], b: string[]) => a.every((c) => b.includes(c));

describe("rollover", () => {
  it("property: recorded sets never contain one another and all have at least 5 keys", () => {
    fc.assert(fc.property(evs, (es) => {
      const s = run(es).at(-1) ?? initialRollover();
      for (const a of s.sets) {
        expect(a.length).toBeGreaterThanOrEqual(MIN_RECORDED);
        for (const b of s.sets) if (a !== b) expect(sub(a, b)).toBe(false);
      }
    }), cfg);
  });

  it("property: the most-ever count never decreases and equals the largest held set", () => {
    fc.assert(fc.property(evs, (es) => {
      const t = run(es);
      let peak = 0;
      for (let i = 0; i < t.length; i++) {
        peak = Math.max(peak, t[i]!.down.length);
        expect(t[i]!.max).toBe(peak);
        if (i > 0) expect(t[i]!.max).toBeGreaterThanOrEqual(t[i - 1]!.max);
      }
    }), cfg);
  });

  it("property: every held set of 5 or more is covered by a recorded set", () => {
    fc.assert(fc.property(evs, (es) => {
      const t = run(es), last = t.at(-1);
      if (!last) return;
      for (const s of t) if (s.down.length >= MIN_RECORDED) expect(last.sets.some((v) => sub(s.down, v))).toBe(true);
    }), cfg);
  });

  it("property: a pinned set is recorded exactly when all its keys were held at once", () => {
    fc.assert(fc.property(evs, fc.subarray(codes, { minLength: 1, maxLength: 9 }), (es, pins) => {
      const t = run(es, pins);
      const held = t.some((s) => pinnedComplete(pins, s.down));
      expect((t.at(-1)?.pinWins.length ?? 0) > 0).toBe(held);
    }), cfg);
  });

  it("repeat keydown and unknown keyup change nothing; blur releases everything", () => {
    const s = press(initialRollover(), "KeyA");
    expect(press(s, "KeyA")).toBe(s);
    expect(release(s, "KeyZ")).toBe(s);
    expect(releaseAll(press(s, "KeyS")).down).toEqual([]);
  });

  it("game keys: nine keys, Space is the shared thumb, fingers map back to keys", () => {
    expect(GAME_KEYS).toHaveLength(9);
    expect(keyFor("L", 1)).toBe("Space");
    expect(keyFor("R", 1)).toBe("Space");
    for (const [code, k] of Object.entries(KEYMAP)) if (k.hand !== "both") expect(keyFor(k.hand, k.finger)).toBe(code);
  });
});
