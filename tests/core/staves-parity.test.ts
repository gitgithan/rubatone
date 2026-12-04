import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { findStaves } from "../../src/core/staves";

// Parity: the TypeScript detector (src/core/staves) and the Python one (services/omr/pages.py) read the same
// row-darkness cases from tests/fixtures/staves-cases.json, and each must give the expected staff count.
// services/omr/test_staves_guard.py reads the same file, so the two cannot drift without a test failing.
// A case with `pending` is a known bug (.kiro/specs/sheet-music-guard/bugfix.md): it must still FAIL here.
// When the bug is fixed, the `it.fails` turns red: delete the `pending` key from the fixture.

type Case = { name: string; why: string; dpi: number; length: number; runs: [number, number, number][]; expected: number; pending?: string };
const fixture = JSON.parse(readFileSync(new URL("../fixtures/staves-cases.json", import.meta.url), "utf8")) as { cases: Case[] };

export function toVector(c: Case): number[] {
  const d = new Array<number>(c.length).fill(0);
  for (const [y, n, f] of c.runs) for (let t = 0; t < n; t++) if (y + t < c.length) d[y + t] = Math.max(d[y + t]!, f);
  return d;
}

describe("staff detector parity fixture (shared with Python)", () => {
  it("the fixture is well formed and names are unique", () => {
    expect(fixture.cases.length).toBeGreaterThan(10);
    expect(new Set(fixture.cases.map((c) => c.name)).size).toBe(fixture.cases.length);
    for (const c of fixture.cases) for (const [y, n, f] of c.runs) { expect(y >= 0 && y + n <= c.length && f >= 0 && f <= 1).toBe(true); }
  });
  for (const c of fixture.cases) {
    const run = () => expect(findStaves(toVector(c), c.dpi)).toBe(c.expected);
    (c.pending ? it.fails : it)(`${c.name}: ${c.why}${c.pending ? ` [pending: ${c.pending}]` : ""}`, run);
  }
});
