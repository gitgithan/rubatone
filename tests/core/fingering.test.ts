import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { assignFingering, fingerScore } from "../../src/core/fingering";
import type { Hand, HandSize, Note } from "../../src/core/types";

const mk = (id: string, hand: Hand, midi: number, start: number): Note =>
  ({ id, hand, midi, start, duration: 1680, bar: 1, voice: 1 });
const seq = (hand: Hand, pitches: number[]) => pitches.map((p, i) => mk(`n${i}`, hand, p, i * 1680));
const CFG = { numRuns: 150, seed: 42 };

// groups of 1..4 notes within an octave, increasing starts
const handArb = fc.constantFrom<Hand>("L", "R");
const notesArb = fc.array(
  fc.tuple(fc.integer({ min: 36, max: 84 }), fc.array(fc.integer({ min: 1, max: 12 }), { maxLength: 3 })),
  { minLength: 1, maxLength: 30 },
).map((gs) => {
  const out: Note[] = [];
  gs.forEach(([base, offs], gi) => {
    const ps = [...new Set([base, ...offs.map((o) => base + o)])];
    ps.forEach((p, k) => out.push(mk(`g${gi}_${k}`, "R", p, gi * 1680)));
  });
  return out;
});
const asHand = (ns: Note[], h: Hand) => ns.map((n) => ({ ...n, hand: h }));
const sizes: HandSize[] = ["small", "medium", "large"];

describe("fingering properties", () => {
  it("every note gets a finger 1..5", () => {
    // Property: groups have at most 4 notes, so all notes are fingered with values in 1..5.
    fc.assert(fc.property(notesArb, handArb, fc.constantFrom(...sizes), (ns, h, s) => {
      const r = assignFingering(asHand(ns, h), h, s);
      return ns.every((n) => { const f = r.fingers[n.id]; return f !== undefined && f >= 1 && f <= 5; });
    }), CFG);
  });
  it("chord fingers are distinct and follow pitch order per hand", () => {
    // Property: within an onset group, fingers are distinct; RH rises with pitch, LH falls.
    fc.assert(fc.property(notesArb, handArb, (ns, h) => {
      const hn = asHand(ns, h);
      const r = assignFingering(hn, h, "medium");
      const groups = new Map<number, Note[]>();
      hn.forEach((n) => groups.set(n.start, [...(groups.get(n.start) ?? []), n]));
      for (const g of groups.values()) {
        const s = g.slice().sort((a, b) => a.midi - b.midi);
        for (let i = 1; i < s.length; i++) {
          const a = r.fingers[s[i - 1]!.id]!, b = r.fingers[s[i]!.id]!;
          if (h === "R" ? !(b > a) : !(b < a)) return false;
        }
      }
      return true;
    }), CFG);
  });
  it("is deterministic", () => {
    // Property: same input gives the same output.
    fc.assert(fc.property(notesArb, handArb, fc.constantFrom(...sizes), (ns, h, s) =>
      JSON.stringify(assignFingering(asHand(ns, h), h, s)) === JSON.stringify(assignFingering(asHand(ns, h), h, s))), CFG);
  });
  it("larger hands never cost more", () => {
    // Property: monotone in hand size: cost(small) >= cost(medium) >= cost(large).
    fc.assert(fc.property(notesArb, handArb, (ns, h) => {
      const hn = asHand(ns, h);
      const c = sizes.map((s) => assignFingering(hn, h, s).cost);
      return c[0]! >= c[1]! && c[1]! >= c[2]!;
    }), CFG);
  });
  it("respects fixed fingers exactly", () => {
    // Property: a user override that is a legal state is kept.
    fc.assert(fc.property(notesArb, handArb, fc.nat(), (ns, h, pick) => {
      const hn = asHand(ns, h);
      const base = assignFingering(hn, h, "medium");
      const n = hn[pick % hn.length]!;
      // choose a finger legal for a lone note; fix a note that is alone in its group
      const alone = hn.filter((x) => hn.filter((y) => y.start === x.start).length === 1);
      if (alone.length === 0) return true;
      const t = alone[pick % alone.length]!;
      const f = (pick % 5) + 1;
      const r = assignFingering(hn, h, "medium", { [t.id]: f });
      void base; void n;
      return r.fingers[t.id] === f;
    }), CFG);
  });
});

describe("fingering examples", () => {
  it("RH five-finger pattern is 1 2 3 4 5", () => {
    const ns = seq("R", [60, 62, 64, 65, 67]);
    const r = assignFingering(ns, "R", "medium");
    expect(ns.map((n) => r.fingers[n.id])).toEqual([1, 2, 3, 4, 5]);
  });
  it("LH ascending pattern an octave lower is 5 4 3 2 1", () => {
    const ns = seq("L", [48, 50, 52, 53, 55]);
    const r = assignFingering(ns, "L", "medium");
    expect(ns.map((n) => r.fingers[n.id])).toEqual([5, 4, 3, 2, 1]);
  });
  it("RH C major scale uses thumb-under without a crossing flag", () => {
    const ns = seq("R", [60, 62, 64, 65, 67, 69, 71, 72]);
    const r = assignFingering(ns, "R", "medium");
    const fs = ns.map((n) => r.fingers[n.id]!);
    expect(fs.filter((f) => f === 1).length).toBeGreaterThanOrEqual(2);
    expect(r.flags.filter((f) => f.reason === "crossing")).toEqual([]);
  });
  it("chord stretch flags depend on hand size", () => {
    const ok = [mk("a", "R", 60, 0), mk("b", "R", 64, 0), mk("c", "R", 67, 0), mk("d", "R", 72, 0)];
    expect(assignFingering(ok, "R", "small").flags.filter((f) => f.reason === "stretch")).toEqual([]);
    const wide = [mk("a", "R", 60, 0), mk("b", "R", 64, 0), mk("c", "R", 67, 0), mk("d", "R", 73, 0)];
    expect(assignFingering(wide, "R", "small").flags.some((f) => f.reason === "stretch")).toBe(true);
    expect(assignFingering(wide, "R", "large").flags.some((f) => f.reason === "stretch")).toBe(false);
  });
  it("fingerScore splits hands", () => {
    const r = fingerScore([mk("a", "R", 60, 0), mk("b", "L", 48, 0)], "medium");
    expect(Object.keys(r.R.fingers)).toEqual(["a"]);
    expect(Object.keys(r.L.fingers)).toEqual(["b"]);
  });
  it("handles 600 notes in under 1 second", () => {
    let x = 12345;
    const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
    const ns: Note[] = [];
    for (let i = 0; i < 600; i++) ns.push(mk(`p${i}`, "R", 36 + Math.floor(rnd() * 60), Math.floor(i / 2) * 1680));
    const t = performance.now();
    assignFingering(ns, "R", "medium");
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

describe("hand-size demo (Octave Climb)", () => {
  it("a large hand takes black-key octaves with 1-4; a small hand plays every octave 1-5", async () => {
    const { readFileSync } = await import("node:fs");
    const { parseMusicXML } = await import("../../src/core/score");
    const { fingerPiece } = await import("../../src/core/transfer");
    const s = parseMusicXML(readFileSync("public/examples/octave_climb.musicxml", "utf8"));
    const small = fingerPiece(s, "small"), large = fingerPiece(s, "large");
    const tops = s.notes.filter((n) => n.hand === "R" && s.notes.some((m) => m.hand === "R" && m.start === n.start && m.midi === n.midi - 12));
    const black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
    for (const n of tops) {
      expect(small.fingers[n.id]).toBe(5);
      if (black(n.midi)) expect(large.fingers[n.id]).toBe(4);
    }
    expect(tops.filter((n) => black(n.midi)).length).toBeGreaterThanOrEqual(3);
  });
});
