// What a passage asks of the computer keyboard (R5.7): which keys must be held together, and whether
// this keyboard has been seen registering them. Pure.
import { GAME_KEYS, keyFor } from "../keymap";
import type { Note } from "../types";

/** Keys held at one moment, with the bars and notes where that happens. Keys are sorted event codes. */
export interface Combo { keys: string[]; bars: number[]; noteIds: string[] }

/** What the keyboard check saw: the most game keys held at once, and the largest sets that registered. */
export interface KeyboardProfile { max: number; sets: string[][] }

const isSubset = (a: string[], b: string[]) => a.every((c) => b.includes(c));

/** Add a set of keys seen held together, keeping only sets that are not inside a larger one. Game keys only. */
export function addSeen(sets: string[][], down: string[]): string[][] {
  const k = [...new Set(down.filter((c) => GAME_KEYS.includes(c)))].sort();
  if (k.length < 2 || sets.some((s) => isSubset(k, s))) return sets;
  return [...sets.filter((s) => !isSubset(s, k)), k];
}

/** Every distinct set of two or more keys held at once while playing `notes` with `fingers`. Held notes count. */
export function keyCombos(notes: Note[], fingers: Record<string, number>): Combo[] {
  const byKeys = new Map<string, Combo>();
  const starts = [...new Set(notes.map((n) => n.start))].sort((a, b) => a - b);
  for (const t of starts) {
    const held = notes.filter((n) => n.start <= t && t < n.start + n.duration && fingers[n.id] !== undefined);
    const keys = [...new Set(held.map((n) => keyFor(n.hand, fingers[n.id]!)))].sort();
    if (keys.length < 2) continue;
    const id = keys.join("+");
    const c = byKeys.get(id) ?? { keys, bars: [], noteIds: [] };
    for (const n of held.filter((h) => h.start === t)) {
      if (!c.bars.includes(n.bar)) c.bars.push(n.bar);
      c.noteIds.push(n.id);
    }
    byKeys.set(id, c);
  }
  return [...byKeys.values()].sort((a, b) => b.keys.length - a.keys.length || a.keys.join().localeCompare(b.keys.join()));
}

export interface KeyboardFit {
  maxNeeded: number;
  /** Combinations never seen registering on this keyboard (all of them when it has not been checked). */
  untested: Combo[];
  /** True when the passage needs more keys at once than this keyboard ever registered. */
  overMax: boolean;
}

export function assessKeyboard(combos: Combo[], profile: KeyboardProfile | null): KeyboardFit {
  const maxNeeded = combos.reduce((m, c) => Math.max(m, c.keys.length), combos.length ? 2 : 1);
  if (!profile) return { maxNeeded, untested: combos, overMax: false };
  const untested = combos.filter((c) => !profile.sets.some((s) => isSubset(c.keys, s)));
  return { maxNeeded, untested, overMax: maxNeeded > profile.max };
}
