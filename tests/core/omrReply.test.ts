import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { ERROR_CODES } from "../../src/core/contracts";
import { checkPages, parseJobReply, parseSubmitReply } from "../../src/core/omrReply";

const cfg = { numRuns: 300, seed: 20261204 };

describe("parseSubmitReply", () => {
  it("accepts a job id on 202", () => expect(parseSubmitReply(202, { job: "abc" })).toEqual({ job: "abc" }));
  it("passes a service error through", () => {
    const r = parseSubmitReply(413, { error: { code: "TOO_LARGE", message: "big", retryable: false } });
    expect(r).toMatchObject({ error: { code: "TOO_LARGE" } });
  });
  it("rejects a missing job, an empty job and a wrong status", () => {
    for (const [s, v] of [[202, {}], [202, { job: "" }], [202, { job: 5 }], [200, { job: "a" }], [202, null]] as const) {
      expect(parseSubmitReply(s, v)).toMatchObject({ error: { code: "BAD_REPLY" } });
    }
  });
});

describe("parseJobReply", () => {
  it("reads a running job", () => expect(parseJobReply(200, { status: "running", pages: 3, done: 1 })).toEqual({ status: "running", pages: 3, done: 1 }));
  it("reads a done job and ignores unknown fields", () => {
    expect(parseJobReply(200, { status: "done", extra: 1, seconds: 4, pages: [{ musicxml: "<a/>", x: 1 }] })).toEqual({ status: "done", pages: ["<a/>"], seconds: 4 });
  });
  it("regression: a null page does not throw, and an empty pages list is rejected", () => {
    expect(parseJobReply(200, { status: "done", pages: [null] })).toMatchObject({ status: "error", error: { code: "BAD_REPLY" } });
    expect(parseJobReply(200, { status: "done", pages: [] })).toMatchObject({ status: "error", error: { code: "BAD_REPLY" } });
    expect(parseJobReply(200, { status: "done", pages: [{ musicxml: "" }] })).toMatchObject({ status: "error" });
    expect(parseJobReply(200, { status: "done", pages: [{ musicxml: "<a/>" }, {}] })).toMatchObject({ status: "error" });
  });
  it("property: arbitrary JSON never throws; a done result has at least one page of strings, an error has a known code", () => {
    fc.assert(fc.property(fc.jsonValue(), fc.integer({ min: 100, max: 599 }), (v, http) => {
      const s = parseJobReply(http, v);
      if (s.status === "done") { expect(s.pages.length).toBeGreaterThan(0); s.pages.forEach((p) => expect(typeof p).toBe("string")); }
      if (s.status === "error") expect(ERROR_CODES).toContain(s.error.code);
    }), cfg);
  });
});

describe("checkPages", () => {
  const done = { status: "done" as const, pages: ["ok", "bad"], seconds: 1 };
  it("maps a page that does not parse to SCORE_PARSE", () => {
    const r = checkPages(done, (x) => { if (x === "bad") throw new Error("nope"); });
    expect(r).toMatchObject({ status: "error", error: { code: "SCORE_PARSE", details: { page: 2 } } });
  });
  it("keeps good pages and non-done statuses unchanged", () => {
    expect(checkPages(done, () => 0)).toBe(done);
    const running = { status: "running" as const, pages: null, done: 0 };
    expect(checkPages(running, () => { throw new Error("x"); })).toBe(running);
  });
});
