// Fingering that transfers between layers (R4.1, R9): computed once on the full score, then
// shown for whichever notes a layer keeps. A note never changes finger when a layer adds or masks others. Pure.
import { fingerScore } from "../fingering";
import type { FingeringFlag, HandSize, Note, Score } from "../types";

export interface PieceFingering { fingers: Record<string, number>; flags: FingeringFlag[] }

/** Finger the whole piece (all bars, both hands, full layer). `fixed` holds the learner's overrides by note id. */
export function fingerPiece(full: Score, size: HandSize, fixed: Record<string, number> = {}): PieceFingering {
  const r = fingerScore(full.notes, size, fixed);
  // The learner's choice always wins, even where the search could not fit it (open bug: infeasible overrides are dropped).
  return { fingers: { ...r.L.fingers, ...r.R.fingers, ...fixed }, flags: [...r.L.flags, ...r.R.flags] };
}

/**
 * The piece's fingering restricted to the notes being shown (a layer, a hand, a bar range).
 * Notes the full-score search left without a finger (more than five at once in a hand, an open bug)
 * are fingered here with every known finger held fixed, so known fingers never change.
 */
export function forNotes(piece: PieceFingering, notes: Note[], size: HandSize = "medium"): PieceFingering {
  const ids = new Set(notes.map((n) => n.id));
  const fingers: Record<string, number> = {};
  for (const id of ids) if (piece.fingers[id] !== undefined) fingers[id] = piece.fingers[id]!;
  if (Object.keys(fingers).length < ids.size) {
    const r = fingerScore(notes, size, fingers);
    for (const n of notes) fingers[n.id] ??= (n.hand === "L" ? r.L : r.R).fingers[n.id] ?? 1;
  }
  return { fingers, flags: piece.flags.filter((f) => ids.has(f.noteId)) };
}
