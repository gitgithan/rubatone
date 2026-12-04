import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseSaved, readingKey } from "../../src/core/library";

describe("saved scores", () => {
  it("property: the same PDF and selection give the same key; a different selection or file gives a different key", async () => {
    await fc.assert(fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 300 }), fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 4 }), async (bytes, sel) => {
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const k = await readingKey(buf, sel);
      expect(k).toMatch(/^[0-9a-f]{64}$/);
      expect(await readingKey(buf, sel)).toBe(k);
      expect(await readingKey(buf, [...sel, 2])).not.toBe(k);
      const other = new Uint8Array(bytes); other[0] = (other[0]! + 1) % 256;
      expect(await readingKey(other.buffer as ArrayBuffer, sel)).not.toBe(k);
    }), { numRuns: 100, seed: 20261205 });
  });

  it("property: anything read back from storage is either a valid entry or dropped, never a crash", () => {
    fc.assert(fc.property(fc.anything(), (v) => {
      const e = parseSaved(v);
      if (e) { expect(e.pages.length).toBeGreaterThan(0); expect(e.key).toMatch(/^[0-9a-f]{64}$/); }
    }), { numRuns: 500, seed: 20261205 });
  });

  it("keeps a valid entry and drops bad finger overrides", () => {
    const e = parseSaved({ key: "a".repeat(64), name: "My piece", savedAt: "2026-12-05T01:00:00Z", pages: ["<score-partwise/>"], fixed: { n1: 3, n2: 9, n3: "x" } });
    expect(e?.fixed).toEqual({ n1: 3 });
  });
});
