// Judge timed key presses and holds against the notes of a layer (R5.1, R5.4). Pure: times are plain numbers in ms.
import { PPQ, type Hand, type Note } from "../types";
import { keyFor } from "../keymap";

export interface Target { id: string; key: string; hand: Hand; finger: number; midi: number; bar: number; startMs: number; endMs: number }
export interface KeyEvent { key: string; downMs: number; upMs: number | null } // upMs null: still held at the end
export type Grade = "perfect" | "good" | "early" | "late" | "missed";
export interface Windows { perfect: number; good: number; match: number } // ms; a press beyond `match` is not this note's
export const DEFAULT_WINDOWS: Windows = { perfect: 50, good: 120, match: 300 };
export const SPACE_TOGETHER_MS = 30; // thumbs struck within this gap share one Space press
export const HOLD_OK = 0.75; // a note counts as held when the key stays down for at least this share of its length

export interface Judged { id: string; bar: number; grade: Grade; offsetMs: number | null; held: number; sharedThumb: boolean }

/** A Space press may take another thumb note only if it starts together with every note it already played. */
function spaceFree(served: { startMs: number }[] | undefined, t: Target): boolean {
  return (served ?? []).every((s) => Math.abs(s.startMs - t.startMs) <= SPACE_TOGETHER_MS);
}

/** Turn layer notes plus fingering into timed targets. speed 0.5 = half tempo; leadInMs shifts everything later. */
export function targetsFromNotes(notes: Note[], fingers: Record<string, number>, tempoBpm: number, speed = 1, leadInMs = 0): Target[] {
  if (!(tempoBpm > 0) || !(speed > 0)) throw new RangeError("tempo and speed must be positive");
  const msPerTick = 60000 / (tempoBpm * speed * PPQ);
  return notes
    .filter((n) => fingers[n.id] !== undefined)
    .map((n) => {
      const finger = fingers[n.id]!;
      return { id: n.id, key: keyFor(n.hand, finger), hand: n.hand, finger, midi: n.midi, bar: n.bar,
        startMs: leadInMs + n.start * msPerTick, endMs: leadInMs + (n.start + n.duration) * msPerTick };
    })
    .sort((a, b) => a.startMs - b.startMs || a.key.localeCompare(b.key));
}

export function gradeOf(offsetMs: number, w: Windows = DEFAULT_WINDOWS): Grade {
  const a = Math.abs(offsetMs);
  if (a <= w.perfect) return "perfect";
  if (a <= w.good) return "good";
  return offsetMs < 0 ? "early" : "late";
}

function heldShare(t: Target, downMs: number, upMs: number | null, runEndMs: number): number {
  const len = t.endMs - t.startMs;
  if (len <= 0) return 1;
  const from = Math.max(downMs, t.startMs), to = Math.min(upMs ?? runEndMs, t.endMs);
  return Math.max(0, Math.min(1, (to - from) / len));
}

/**
 * Match each target to the closest unused press of its key within the match window.
 * Space is shared by both thumbs: one press may serve thumb notes struck together (starts within
 * SPACE_TOGETHER_MS of the first note it served), never two notes of the same hand further apart.
 * A thumb note whose start falls while the other hand's thumb holds Space counts as on time (documented limitation).
 */
export function judgeRun(targets: Target[], events: KeyEvent[], w: Windows = DEFAULT_WINDOWS): Judged[] {
  const runEnd = Math.max(0, ...targets.map((t) => t.endMs), ...events.map((e) => e.upMs ?? e.downMs));
  const used = new Set<number>();
  const spaceServed = new Map<number, { hand: Hand; startMs: number }[]>(); // thumb notes each Space press played
  const order = [...targets].sort((a, b) => a.startMs - b.startMs);
  const out = new Map<string, Judged>();
  for (const t of order) {
    let best = -1, bestAbs = Infinity;
    events.forEach((e, i) => {
      if (e.key !== t.key) return;
      if (t.key !== "Space" ? used.has(i) : !spaceFree(spaceServed.get(i), t)) return;
      const d = Math.abs(e.downMs - t.startMs);
      if (d <= w.match && d < bestAbs) { best = i; bestAbs = d; }
    });
    if (best >= 0) {
      const e = events[best]!;
      if (t.key !== "Space") used.add(best); else spaceServed.set(best, [...(spaceServed.get(best) ?? []), { hand: t.hand, startMs: t.startMs }]);
      out.set(t.id, { id: t.id, bar: t.bar, grade: gradeOf(e.downMs - t.startMs, w), offsetMs: e.downMs - t.startMs, held: heldShare(t, e.downMs, e.upMs, runEnd), sharedThumb: false });
      continue;
    }
    // Only a Space press that already played an earlier thumb note counts (the other thumb is holding).
    // A stray early press does not: otherwise pressing far too early would beat pressing slightly early.
    const holding = t.key === "Space" ? events.find((e, i) => spaceServed.get(i)?.some((s) => s.hand !== t.hand) && e.downMs < t.startMs && (e.upMs === null || e.upMs > t.startMs)) : undefined;
    if (holding) {
      out.set(t.id, { id: t.id, bar: t.bar, grade: "perfect", offsetMs: 0, held: heldShare(t, t.startMs, holding.upMs, runEnd), sharedThumb: true });
    } else {
      out.set(t.id, { id: t.id, bar: t.bar, grade: "missed", offsetMs: null, held: 0, sharedThumb: false });
    }
  }
  return targets.map((t) => out.get(t.id)!);
}

const POINTS: Record<Grade, number> = { perfect: 1, good: 0.75, early: 0.35, late: 0.35, missed: 0 };

/** 0..100: timing points, with a held note worth full marks and a released-early note worth 80 percent. */
export function runScore(js: Judged[]): number {
  if (js.length === 0) return 100;
  const pts = js.reduce((a, j) => a + POINTS[j.grade] * (j.grade === "missed" ? 0 : j.held >= HOLD_OK ? 1 : 0.8), 0);
  return Math.round((pts / js.length) * 1000) / 10;
}
