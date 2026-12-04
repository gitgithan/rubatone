// Pure layer builder: simplifies a Score without changing bars, key, meter or tempo.
import type { Hand, LayerLevel, Note, Score } from "../types";

export type HandChoice = "both" | Hand;

const byPitch = (a: Note, b: Note) => a.midi - b.midi || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Group notes of one hand by onset, ascending; each group sorted low to high. */
function chordsOf(notes: Note[]): Note[][] {
  const map = new Map<number, Note[]>();
  for (const n of notes) {
    const g = map.get(n.start);
    if (g) g.push(n); else map.set(n.start, [n]);
  }
  return [...map.keys()].sort((a, b) => a - b).map((k) => map.get(k)!.sort(byPitch));
}

/** Clip each note so it ends no later than the next kept onset (input sorted by start). */
function clipMonophonic(kept: Note[]): Note[] {
  return kept.map((n, i) => {
    const next = kept[i + 1];
    const end = next ? Math.min(n.start + n.duration, next.start) : n.start + n.duration;
    return { ...n, duration: end - n.start };
  });
}

function melody(notes: Note[], pick: "high" | "low"): Note[] {
  const kept = chordsOf(notes).map((c) => (pick === "high" ? c[c.length - 1]! : c[0]!));
  return clipMonophonic(kept);
}

function beatOneBass(notes: Note[], score: Score): Note[] {
  const kept: Note[] = [];
  for (const bar of score.bars) {
    const first = notes.filter((n) => n.start === bar.start).sort(byPitch)[0];
    if (first) kept.push(first);
  }
  kept.sort((a, b) => a.start - b.start);
  return kept.map((n, i) => {
    const bar = score.bars.find((b) => b.number === n.bar);
    const barEnd = bar ? bar.start + bar.expected : n.start + n.duration;
    const next = kept[i + 1];
    const end = Math.min(next ? next.start : barEnd, barEnd);
    return { ...n, duration: Math.max(end - n.start, 1) };
  });
}

function reduceChords(notes: Note[]): Note[] {
  const out: Note[] = [];
  for (const c of chordsOf(notes)) {
    if (c.length <= 3) { out.push(...c); continue; }
    const lo = c[0]!, hi = c[c.length - 1]!;
    const mid = (lo.midi + hi.midi) / 2;
    const inner = c.slice(1, -1);
    let best = inner[0]!;
    for (const n of inner) if (Math.abs(n.midi - mid) < Math.abs(best.midi - mid)) best = n;
    out.push(lo, best, hi);
  }
  return out;
}

export function makeLayer(score: Score, level: LayerLevel, hands: HandChoice = "both"): Score {
  const sel = (h: Hand) => hands === "both" || hands === h;
  const rh = sel("R") ? score.notes.filter((n) => n.hand === "R") : [];
  const lh = sel("L") ? score.notes.filter((n) => n.hand === "L") : [];
  let r: Note[], l: Note[];
  switch (level) {
    case 1: r = melody(rh, "high"); l = beatOneBass(lh, score); break;
    case 2: r = melody(rh, "high"); l = melody(lh, "low"); break;
    case 3: r = reduceChords(rh); l = reduceChords(lh); break;
    default: r = rh; l = lh;
  }
  const notes = [...r, ...l].map((n) => ({ ...n }));
  if (level === 4) {
    const order = new Map(score.notes.map((n, i) => [n.id, i]));
    notes.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  } else {
    notes.sort((a, b) => a.start - b.start || (a.hand === b.hand ? 0 : a.hand === "L" ? -1 : 1) || a.midi - b.midi);
  }
  return { ...score, bars: score.bars.map((b) => ({ ...b })), timeSignature: { ...score.timeSignature }, notes };
}

export interface LayerStats {
  levels: Record<LayerLevel, { L: number; R: number; total: number }>;
}

export function layerStats(score: Score): LayerStats {
  const levels = {} as LayerStats["levels"];
  for (const lv of [1, 2, 3, 4] as LayerLevel[]) {
    const s = makeLayer(score, lv);
    const L = s.notes.filter((n) => n.hand === "L").length;
    const R = s.notes.length - L;
    levels[lv] = { L, R, total: L + R };
  }
  return { levels };
}

export interface LayerDiff { added: Note[]; lengthChanged: Note[]; byBar: { bar: number; added: number }[] }

/** What layer `level` adds over the layer below (R9.5). Layers nest, so going up only adds notes. */
export function layerDiff(score: Score, level: LayerLevel, hands: HandChoice, keep: (n: Note) => boolean = () => true): LayerDiff {
  if (level === 1) return { added: [], lengthChanged: [], byBar: [] };
  const below = new Map(makeLayer(score, (level - 1) as LayerLevel, hands).notes.map((n) => [n.id, n]));
  const here = makeLayer(score, level, hands).notes.filter(keep);
  const added = here.filter((n) => !below.has(n.id));
  const lengthChanged = here.filter((n) => below.has(n.id) && below.get(n.id)!.duration !== n.duration);
  const counts = new Map<number, number>();
  for (const n of added) counts.set(n.bar, (counts.get(n.bar) ?? 0) + 1);
  return { added, lengthChanged, byBar: [...counts].sort((a, b) => a[0] - b[0]).map(([bar, c]) => ({ bar, added: c })) };
}
