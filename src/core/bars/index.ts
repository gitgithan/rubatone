import { PPQ } from "../types";
import type { Bar, Note, Score } from "../types";

/** Standard durations in ticks, longest first. */
export const STANDARD_DURATIONS: readonly number[] = [
  4 * PPQ, 3 * PPQ, 2 * PPQ, 1.5 * PPQ, PPQ, 0.75 * PPQ, PPQ / 2, PPQ / 4, PPQ / 6,
  PPQ / 3, // triplet eighth
].map(Math.round).sort((a, b) => b - a);

interface Item { note: Note; offset: number; duration: number }

const end = (items: Item[]) => items.reduce((m, i) => Math.max(m, i.offset + i.duration), 0);

/** Try every single-note shortening; return the unique fixed voice, or null. */
function fixVoice(items: Item[], expected: number): Item[] | null {
  const results = new Map<string, Item[]>();
  const exact = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const oldEnd = it.offset + it.duration;
    for (const d of STANDARD_DURATIONS) {
      if (d >= it.duration) continue;
      const delta = it.duration - d;
      const next = items.map((o, j) =>
        j === i ? { ...o, duration: d }
        : j !== i && o.offset >= oldEnd ? { ...o, offset: o.offset - delta } : o);
      const e = end(next);
      if (e > expected) continue;
      const key = next.map((o) => `${o.note.id}:${o.offset}:${o.duration}`).join("|");
      results.set(key, next);
      if (e === expected) exact.add(key);
    }
  }
  // Prefer candidates that fill the bar exactly; otherwise accept ones that end early.
  const keys = exact.size > 0 ? [...exact] : [...results.keys()];
  return keys.length === 1 ? results.get(keys[0]!) ?? null : null;
}

const cmp = (a: Note, b: Note) =>
  a.start - b.start || (a.hand < b.hand ? -1 : a.hand > b.hand ? 1 : 0) || a.midi - b.midi ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function repairBars(score: Score): Score {
  const bars = [...score.bars].sort((a, b) => a.number - b.number);
  const byBar = new Map<number, Note[]>();
  for (const n of score.notes) {
    const l = byBar.get(n.bar);
    if (l) l.push(n); else byBar.set(n.bar, [n]);
  }
  const outNotes: Note[] = [];
  const outBars: Bar[] = [];
  let cursor = 0;
  for (const bar of bars) {
    const notes = byBar.get(bar.number) ?? [];
    byBar.delete(bar.number);
    const voices = new Map<string, Item[]>();
    for (const n of notes) {
      const k = `${n.hand}${n.voice}`;
      const it = { note: n, offset: n.start - bar.start, duration: n.duration };
      const l = voices.get(k);
      if (l) l.push(it); else voices.set(k, [it]);
    }
    let changed = false;
    let unresolved = false;
    const finalItems: Item[] = [];
    for (const items of voices.values()) {
      items.sort((a, b) => a.offset - b.offset || cmp(a.note, b.note));
      let cur = items;
      if (end(cur) > bar.expected) {
        const fixed = fixVoice(cur, bar.expected);
        if (fixed) { cur = fixed; changed = true; } else unresolved = true;
      }
      finalItems.push(...cur);
    }
    const review = unresolved || bar.status === "needs-review";
    if (review) {
      for (const it of finalItems) {
        if (it.offset + it.duration > bar.expected) {
          it.offset = Math.min(it.offset, bar.expected - 1);
          it.duration = bar.expected - it.offset;
        }
      }
    }
    const status = review ? "needs-review" : changed || bar.status === "repaired" ? "repaired" : "ok";
    for (const it of finalItems) {
      outNotes.push({ ...it.note, start: cursor + it.offset, duration: it.duration });
    }
    outBars.push({
      ...bar, start: cursor, status,
      written: status === "needs-review" ? end(finalItems) : bar.expected,
    });
    cursor += bar.expected;
  }
  for (const rest of byBar.values()) outNotes.push(...rest.map((n) => ({ ...n }))); // notes of unknown bars
  outNotes.sort(cmp);
  return { ...score, notes: outNotes, bars: outBars };
}

export interface BarReport { ok: number; repaired: number; needsReview: number; reviewBars: number[] }

export function barReport(score: Score): BarReport {
  const r: BarReport = { ok: 0, repaired: 0, needsReview: 0, reviewBars: [] };
  for (const b of score.bars) {
    if (b.status === "ok") r.ok++;
    else if (b.status === "repaired") r.repaired++;
    else { r.needsReview++; r.reviewBars.push(b.number); }
  }
  return r;
}
