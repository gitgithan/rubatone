import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseSettings, readStored, writeStored, type Settings } from "../../src/ui/app/settings";

const cfg = { numRuns: 300, seed: 20261204 };

describe("parseSettings", () => {
  it("property: never throws on arbitrary strings and always returns a valid shape", () => {
    fc.assert(fc.property(fc.oneof(fc.string(), fc.json(), fc.constant(null)), (raw) => {
      const s = parseSettings(raw);
      expect([null, "small", "medium", "large"]).toContain(s.handSize);
      expect(s.pxPerMm === null || (s.pxPerMm > 0.5 && s.pxPerMm < 50)).toBe(true);
    }), cfg);
  });
  it("keeps valid stored values and drops invalid ones", () => {
    expect(parseSettings('{"handSize":"large","pxPerMm":4}')).toEqual({ handSize: "large", pxPerMm: 4, keyboard: null });
    expect(parseSettings('{"handSize":"huge","pxPerMm":-1}')).toEqual({ handSize: null, pxPerMm: null, keyboard: null });
    expect(parseSettings("null")).toEqual({ handSize: null, pxPerMm: null, keyboard: null });
  });
});

describe("settings storage", () => {
  // Regression: writeStored once called itself, the recursion was swallowed by its catch, and nothing was ever saved.
  it("property: what is written is read back unchanged", () => {
    const settings = fc.record({
      handSize: fc.constantFrom<Settings["handSize"]>("small", "medium", "large", null),
      pxPerMm: fc.option(fc.double({ min: 0.6, max: 49, noNaN: true }), { nil: null }),
      keyboard: fc.option(fc.record({ max: fc.integer({ min: 0, max: 9 }), sets: fc.array(fc.subarray(["KeyA", "KeyS", "KeyD", "KeyF", "Space", "KeyJ", "KeyK", "KeyL", "Semicolon"], { minLength: 2 }), { maxLength: 5 }) }), { nil: null }),
    });
    fc.assert(fc.property(settings, (st) => {
      const mem = new Map<string, string>();
      const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
      writeStored(st, store);
      expect(parseSettings(readStored(store))).toEqual(st);
    }), { numRuns: 200, seed: 20261205 });
  });
  it("a throwing store never throws to the caller", () => {
    const bad = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(() => writeStored(parseSettings(null), bad)).not.toThrow();
    expect(readStored(bad)).toBeNull();
  });
});
