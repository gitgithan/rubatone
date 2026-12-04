// Turn a judged run into per-bar stats and at most three concrete suggestions (R6). Pure.
import type { FingeringFlag } from "../types";
import { HOLD_OK, runScore, type Judged } from "../judge";

export interface BarStat { bar: number; notes: number; hit: number; accuracy: number; meanOffsetMs: number | null; spreadMs: number | null; heldOk: number }
export interface Suggestion { area: "notes" | "rhythm" | "steadiness" | "holding" | "fingering"; bars: number[]; text: string }
export interface RunReport { score: number; notes: number; hit: number; perfect: number; bars: BarStat[]; hurried: number[]; dragged: number[]; suggestions: Suggestion[] }

const HURRY_MS = -40, DRAG_MS = 40;

export function barStats(js: Judged[]): BarStat[] {
  const by = new Map<number, Judged[]>();
  for (const j of js) (by.get(j.bar) ?? by.set(j.bar, []).get(j.bar)!).push(j);
  return [...by.keys()].sort((a, b) => a - b).map((bar) => {
    const g = by.get(bar)!, hits = g.filter((j) => j.grade !== "missed");
    const offs = hits.filter((j) => !j.sharedThumb).map((j) => j.offsetMs!);
    const mean = offs.length ? offs.reduce((a, b) => a + b, 0) / offs.length : null;
    const spread = offs.length > 1 && mean !== null ? Math.sqrt(offs.reduce((a, o) => a + (o - mean) ** 2, 0) / offs.length) : null;
    return { bar, notes: g.length, hit: hits.length, accuracy: Math.round((hits.length / g.length) * 100), meanOffsetMs: mean, spreadMs: spread, heldOk: hits.filter((j) => j.held >= HOLD_OK).length };
  });
}

/** Group bar numbers into ranges for readable text: [3,4,5,9] -> "3-5, 9". */
export function barRanges(bars: number[]): string {
  const s = [...new Set(bars)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j++;
    out.push(i === j ? `${s[i]}` : `${s[i]}-${s[j]}`);
    i = j;
  }
  return out.join(", ");
}

export function buildReport(js: Judged[], flags: FingeringFlag[] = [], noteBar: Record<string, number> = {}): RunReport {
  const bars = barStats(js);
  const hurried = bars.filter((b) => b.meanOffsetMs !== null && b.meanOffsetMs < HURRY_MS).map((b) => b.bar);
  const dragged = bars.filter((b) => b.meanOffsetMs !== null && b.meanOffsetMs > DRAG_MS).map((b) => b.bar);
  const cands: (Suggestion & { weight: number })[] = [];

  const weak = bars.filter((b) => b.accuracy < 70).sort((a, b) => a.accuracy - b.accuracy).map((b) => b.bar);
  if (weak.length) {
    const flagged = weak.filter((b) => flags.some((f) => noteBar[f.noteId] === b));
    if (flagged.length) cands.push({ area: "fingering", bars: flagged.slice(0, 4), weight: 100, text: `Bars ${barRanges(flagged.slice(0, 4))} have flagged fingering and many missed notes. Try recomputing the fingering there, or practise each hand alone at 60 percent.` });
    cands.push({ area: "notes", bars: weak.slice(0, 4), weight: 90 - weak.length, text: `Notes are missed most in bars ${barRanges(weak.slice(0, 4))}. Loop those bars at a slower tempo until they are clean, then speed up.` });
  }
  if (hurried.length) cands.push({ area: "rhythm", bars: hurried, weight: 60 + hurried.length, text: `You hurried in bars ${barRanges(hurried)}. Count the beat aloud or tap Space on each beat before playing these bars.` });
  if (dragged.length) cands.push({ area: "rhythm", bars: dragged, weight: 58 + dragged.length, text: `You dragged in bars ${barRanges(dragged)}. Look ahead to the next notes and prepare the fingers before the beat.` });
  const shaky = bars.filter((b) => b.spreadMs !== null && b.spreadMs > 70).map((b) => b.bar);
  if (shaky.length) cands.push({ area: "steadiness", bars: shaky, weight: 50 + shaky.length, text: `The pulse wavers in bars ${barRanges(shaky)}. Play them with a click at a slower tempo to steady the beat.` });
  const shortHeld = bars.filter((b) => b.hit > 0 && b.heldOk / b.hit < 0.6).map((b) => b.bar);
  if (shortHeld.length) cands.push({ area: "holding", bars: shortHeld, weight: 40 + shortHeld.length, text: `Notes are released early in bars ${barRanges(shortHeld)}. Hold each key for its full length; long notes carry the line.` });

  const suggestions = cands.sort((a, b) => b.weight - a.weight).slice(0, 3).map(({ weight: _w, ...s }) => s);
  return { score: runScore(js), notes: js.length, hit: js.filter((j) => j.grade !== "missed").length, perfect: js.filter((j) => j.grade === "perfect").length, bars, hurried, dragged, suggestions };
}
