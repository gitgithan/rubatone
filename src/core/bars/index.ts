import { PPQ } from "../types";
import type { Bar, Note, Score } from "../types";

/** Standard durations in ticks, longest first. */
export const STANDARD_DURATIONS: readonly number[] = [
  4 * PPQ, 3 * PPQ, 2 * PPQ, 1.5 * PPQ, PPQ, 0.75 * PPQ, PPQ / 2, PPQ / 4, PPQ / 6,
  PPQ / 3, // triplet eighth
  (2 * PPQ) / 3, // triplet quarter
  PPQ / 12, // triplet sixteenth
].map(Math.round).sort((a, b) => b - a);

interface Item { note: Note; offset: number; duration: number }

const end = (items: Item[]) => items.reduce((m, i) => Math.max(m, i.offset + i.duration), 0);

const keyOf = (voices: Item[][]) =>
  voices.map((v) => v.map((o) => `${o.note.id}:${o.offset}:${o.duration}`).join("|")).join("#");
const barEnd = (voices: Item[][]) => voices.reduce((m, v) => Math.max(m, end(v)), 0);

/**
 * Simile triplets: printed editions mark the "3" on the first bars only, and homr reads the later figures as
 * plain eighths. A voice that ends at exactly 3/2 of the bar is read as triplets (all offsets and durations
 * times 2/3), provided every scaled value is an integer tick and every scaled duration is standard.
 */
function scaleTriplets(items: Item[], expected: number): Item[] | null {
  if (items.length === 0 || end(items) * 2 !== expected * 3) return null;
  const scaled: Item[] = [];
  for (const it of items) {
    const o = it.offset * 2;
    const d = it.duration * 2;
    if (o % 3 !== 0 || d % 3 !== 0 || !STANDARD_DURATIONS.includes(d / 3)) return null;
    scaled.push({ ...it, offset: o / 3, duration: d / 3 });
  }
  return scaled;
}

/** Try every single-note shortening; return the unique voice that ends exactly at `expected`, or null. */
function fixVoice(items: Item[], expected: number): Item[] | null {
  const exact = new Map<string, Item[]>();
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const oldEnd = it.offset + it.duration;
    for (const d of STANDARD_DURATIONS) {
      if (d >= it.duration) continue;
      const delta = it.duration - d;
      const next = items.map((o, j) =>
        j === i ? { ...o, duration: d }
        : o.offset >= oldEnd ? { ...o, offset: o.offset - delta } : o);
      if (end(next) !== expected) continue; // F6: only exact fits are accepted
      exact.set(keyOf([next]), next);
    }
  }
  return exact.size === 1 ? [...exact.values()][0]! : null;
}

/**
 * Repair an under-full bar. Candidates are single-note lengthenings; only if none fits, the insertion of
 * one missing rest between two notes of a voice. A fix counts only when the notes then end exactly at
 * `expected`, and only a unique fix is applied.
 */
function fixUnder(voices: Item[][], expected: number): Item[][] | null {
  const gap = expected - barEnd(voices);
  const lengthen = new Map<string, Item[][]>();
  const insert = new Map<string, Item[][]>();
  voices.forEach((items, v) => {
    const put = (m: Map<string, Item[][]>, next: Item[]) => {
      const cand = voices.map((x, k) => (k === v ? next : x));
      if (barEnd(cand) === expected) m.set(keyOf(cand), cand);
    };
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      const oldEnd = it.offset + it.duration;
      for (const d of STANDARD_DURATIONS) {
        if (d <= it.duration) continue;
        const delta = d - it.duration;
        put(lengthen, items.map((o, j) =>
          j === i ? { ...o, duration: d } : o.offset >= oldEnd ? { ...o, offset: o.offset + delta } : o));
      }
    }
    if (STANDARD_DURATIONS.includes(gap)) {
      const offsets = [...new Set(items.map((o) => o.offset))].sort((a, b) => a - b).slice(1);
      for (const at of offsets) put(insert, items.map((o) => (o.offset >= at ? { ...o, offset: o.offset + gap } : o)));
    }
  });
  const pool = lengthen.size > 0 ? lengthen : insert;
  return pool.size === 1 ? [...pool.values()][0]! : null;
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
    const wasReview = bar.status === "needs-review";
    let changed = false;
    let unresolved = false;
    let lists: Item[][] = [...voices.values()].map((items) => items.sort((a, b) => a.offset - b.offset || cmp(a.note, b.note)));
    lists = lists.map((cur) => {
      if (end(cur) <= bar.expected) return cur;
      const fixed = scaleTriplets(cur, bar.expected) ?? fixVoice(cur, bar.expected);
      if (fixed) { changed = true; return fixed; }
      unresolved = true;
      return cur;
    });
    const e = barEnd(lists);
    if (!unresolved && e > 0 && e < bar.expected) {
      if (wasReview) {
        const fixed = fixUnder(lists, bar.expected);
        if (fixed) { lists = fixed; changed = true; } else unresolved = true;
      } else if (bar.number === bars[0]!.number) {
        // F10: a short first bar is a pickup; its notes sit at the end of the bar so the next bar starts on time.
        for (const l of lists) for (const it of l) it.offset += bar.expected - e;
      }
    }
    const finalItems = lists.flat();
    const review = unresolved || (wasReview && !changed);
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
