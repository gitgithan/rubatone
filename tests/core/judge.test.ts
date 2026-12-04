import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { DEFAULT_WINDOWS, gradeOf, judgeRun, runScore, targetsFromNotes, type KeyEvent, type Target } from "../../src/core/judge";
import { buildReport, barRanges } from "../../src/core/report";
import { PPQ, type Note } from "../../src/core/types";

const cfg = { numRuns: 300, seed: 20261204 };
const KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL", "Semicolon", "Space"];
// Targets 1 s apart so no press can fall in two notes' match windows.
const targetsArb = fc.array(fc.record({ key: fc.constantFrom(...KEYS), len: fc.integer({ min: 100, max: 900 }) }), { minLength: 1, maxLength: 20 })
  .map((xs) => xs.map((x, i): Target => ({ id: `t${i}`, key: x.key, hand: "R", finger: 2, midi: 60, bar: 1 + Math.floor(i / 4), startMs: 1000 * (i + 1), endMs: 1000 * (i + 1) + x.len })));
const perfectRun = (ts: Target[]): KeyEvent[] => ts.map((t) => ({ key: t.key, downMs: t.startMs, upMs: t.endMs }));

describe("judge", () => {
  it("property: a perfect run scores 100 with every note perfect and held", () => {
    fc.assert(fc.property(targetsArb, (ts) => {
      const js = judgeRun(ts, perfectRun(ts));
      expect(js.every((j) => j.grade === "perfect" && j.held === 1)).toBe(true);
      expect(runScore(js)).toBe(100);
    }), cfg);
  });

  it("property: moving one press further from its note never raises the score", () => {
    fc.assert(fc.property(targetsArb, fc.nat(), fc.integer({ min: -280, max: 280 }), fc.integer({ min: 0, max: 400 }), (ts, pick, off, extra) => {
      const i = pick % ts.length;
      const shift = (d: number) => perfectRun(ts).map((e, k) => (k === i ? { ...e, downMs: e.downMs + d } : e));
      const near = runScore(judgeRun(ts, shift(off)));
      const far = runScore(judgeRun(ts, shift(off + Math.sign(off || 1) * extra)));
      expect(far).toBeLessThanOrEqual(near);
    }), cfg);
  });

  it("property: a thumb note is never missed while the other thumb holds Space", () => {
    fc.assert(fc.property(fc.integer({ min: 400, max: 5000 }), fc.integer({ min: 350, max: 2000 }), fc.integer({ min: 50, max: 2000 }), (start, gap, len) => {
      const other: Target = { id: "o", key: "Space", hand: "R", finger: 1, midi: 62, bar: 1, startMs: start - gap, endMs: start + len };
      const t: Target = { id: "x", key: "Space", hand: "L", finger: 1, midi: 60, bar: 1, startMs: start, endMs: start + len };
      const [, j] = judgeRun([other, t], [{ key: "Space", downMs: start - gap, upMs: null }]);
      expect(j!.grade).not.toBe("missed");
      expect(j!.sharedThumb).toBe(true);
    }), cfg);
  });

  it("regression (shrunk by fast-check): a stray Space press 301 ms early does not beat one 166 ms early", () => {
    const ts: Target[] = [
      { id: "t0", key: "KeyA", hand: "R", finger: 2, midi: 60, bar: 1, startMs: 1000, endMs: 1100 },
      { id: "t1", key: "KeyA", hand: "R", finger: 2, midi: 60, bar: 1, startMs: 2000, endMs: 2100 },
      { id: "t2", key: "Space", hand: "R", finger: 2, midi: 60, bar: 1, startMs: 3000, endMs: 3100 },
      { id: "t3", key: "KeyA", hand: "R", finger: 2, midi: 60, bar: 1, startMs: 4000, endMs: 4100 },
    ];
    const run = (d: number) => runScore(judgeRun(ts, ts.map((t) => ({ key: t.key, downMs: t.startMs + (t.id === "t2" ? d : 0), upMs: t.endMs }))));
    expect(run(-301)).toBeLessThanOrEqual(run(-166));
  });

  it("property: one Space press never satisfies two thumb notes of the same hand more than 30 ms apart", () => {
    // Invariant: a press serves at most the thumb notes struck together; a later note of the same hand needs its own press.
    fc.assert(fc.property(fc.integer({ min: 400, max: 5000 }), fc.integer({ min: 31, max: 300 }), fc.integer({ min: -60, max: 60 }), fc.constantFrom("L", "R" as const), fc.boolean(), (start, gap, off, hand, held) => {
      const a: Target = { id: "a", key: "Space", hand: hand as "L" | "R", finger: 1, midi: 60, bar: 1, startMs: start, endMs: start + 100 };
      const b: Target = { ...a, id: "b", startMs: start + gap, endMs: start + gap + 100 };
      const [, jb] = judgeRun([a, b], [{ key: "Space", downMs: start + off, upMs: held ? null : start + 50 }]);
      expect(jb!.grade).toBe("missed");
    }), cfg);
  });

  it("regression: a Space press for a thumb note 200 ms later in the same hand does not count for the second note", () => {
    const a: Target = { id: "a", key: "Space", hand: "L", finger: 1, midi: 60, bar: 1, startMs: 1000, endMs: 1100 };
    const b: Target = { ...a, id: "b", startMs: 1200, endMs: 1300 };
    expect(judgeRun([a, b], [{ key: "Space", downMs: 1000, upMs: 1100 }]).map((j) => j.grade)).toEqual(["perfect", "missed"]);
  });

  it("one Space press serves both thumbs struck together", () => {
    const a: Target = { id: "l", key: "Space", hand: "L", finger: 1, midi: 55, bar: 1, startMs: 1000, endMs: 1500 };
    const b: Target = { ...a, id: "r", hand: "R", midi: 60 };
    const js = judgeRun([a, b], [{ key: "Space", downMs: 1010, upMs: 1500 }]);
    expect(js.map((j) => j.grade)).toEqual(["perfect", "perfect"]);
  });

  it("other keys are not shared: one press cannot serve two notes", () => {
    const a: Target = { id: "a", key: "KeyJ", hand: "R", finger: 2, midi: 60, bar: 1, startMs: 1000, endMs: 1100 };
    const js = judgeRun([a, { ...a, id: "b", startMs: 1150, endMs: 1300 }], [{ key: "KeyJ", downMs: 1000, upMs: 1100 }]);
    expect(js.map((j) => j.grade)).toEqual(["perfect", "missed"]);
  });

  it("grades by window: 50 ms perfect, 120 ms good, beyond is early or late", () => {
    expect(gradeOf(-50)).toBe("perfect");
    expect(gradeOf(119)).toBe("good");
    expect(gradeOf(-121)).toBe("early");
    expect(gradeOf(200)).toBe("late");
    expect(judgeRun([{ id: "z", key: "KeyA", hand: "L", finger: 5, midi: 48, bar: 1, startMs: 1000, endMs: 1200 }], [{ key: "KeyA", downMs: 1000 + DEFAULT_WINDOWS.match + 1, upMs: 1400 }])[0]!.grade).toBe("missed");
  });

  it("releasing early lowers the score below a held run", () => {
    const t: Target = { id: "h", key: "KeyD", hand: "L", finger: 3, midi: 50, bar: 1, startMs: 1000, endMs: 2000 };
    expect(runScore(judgeRun([t], [{ key: "KeyD", downMs: 1000, upMs: 1200 }]))).toBeLessThan(100);
  });

  it("targets follow tempo and speed: half speed doubles every time", () => {
    const n: Note = { id: "n", hand: "R", midi: 60, start: PPQ, duration: PPQ, bar: 1, voice: 1 };
    const [full] = targetsFromNotes([n], { n: 2 }, 60);
    const [half] = targetsFromNotes([n], { n: 2 }, 60, 0.5);
    expect(full!.startMs).toBeCloseTo(1000);
    expect(half!.startMs).toBeCloseTo(2000);
    expect(full!.key).toBe("KeyJ");
  });
});

describe("report", () => {
  it("property: never more than three suggestions; a perfect run gets none", () => {
    fc.assert(fc.property(targetsArb, fc.array(fc.integer({ min: -400, max: 400 })), (ts, offs) => {
      const ev = perfectRun(ts).map((e, i) => ({ ...e, downMs: e.downMs + (offs[i] ?? 0) }));
      expect(buildReport(judgeRun(ts, ev)).suggestions.length).toBeLessThanOrEqual(3);
      expect(buildReport(judgeRun(ts, perfectRun(ts))).suggestions).toEqual([]);
    }), cfg);
  });

  it("finds hurried bars and names them", () => {
    const ts: Target[] = [0, 1, 2, 3].map((i) => ({ id: `${i}`, key: KEYS[i]!, hand: "R", finger: 2, midi: 60, bar: 2, startMs: 1000 * (i + 1), endMs: 1000 * (i + 1) + 300 }));
    const r = buildReport(judgeRun(ts, perfectRun(ts).map((e) => ({ ...e, downMs: e.downMs - 90 }))));
    expect(r.hurried).toEqual([2]);
    expect(r.suggestions[0]!.text).toContain("hurried in bars 2");
  });

  it("bar ranges read naturally", () => {
    expect(barRanges([9, 3, 4, 5, 4])).toBe("3-5, 9");
  });
});
