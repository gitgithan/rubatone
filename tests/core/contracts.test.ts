import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { ERROR_CODES, parseEnvelope } from "../../src/core/contracts";

describe("contracts", () => {
  it("every service error code is known to the app", () => {
    const py = readFileSync("services/omr/app.py", "utf8");
    const block = py.slice(py.indexOf("ERRORS = {"), py.indexOf("}", py.indexOf("ERRORS = {")));
    const codes = [...block.matchAll(/"([A-Z_]+)":/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(5);
    for (const c of codes) expect(ERROR_CODES).toContain(c);
  });

  it("property: arbitrary JSON never crashes the envelope parser, and a result always has a known code", () => {
    fc.assert(fc.property(fc.jsonValue(), (v) => {
      const e = parseEnvelope(v);
      if (e) expect(ERROR_CODES).toContain(e.code);
    }), { numRuns: 300, seed: 20261204 });
  });

  it("keeps known codes and details", () => {
    expect(parseEnvelope({ error: { code: "TOO_LARGE", message: "m", details: { a: 1 }, retryable: false } })).toEqual({ code: "TOO_LARGE", message: "m", details: { a: 1 }, retryable: false });
    expect(parseEnvelope({ error: { code: "WHAT", message: "m" } })!.code).toBe("BAD_REPLY");
  });
});
