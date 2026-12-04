// Shared contracts for the pure core. Change only in a dedicated wave.
// All times are integer ticks so triplets and dotted notes stay exact.
export const PPQ = 1680; // ticks per quarter note (divisible by 2,3,4,5,6,7,8,10,12,16,20,24,...)

export type Hand = "L" | "R";
export type HandSize = "small" | "medium" | "large";
export type LayerLevel = 1 | 2 | 3 | 4; // 1 = fewest notes, 4 = full score

export interface TimeSignature { beats: number; beatType: number }

export interface Note {
  id: string;        // stable, unique within a Score
  hand: Hand;
  midi: number;      // 0..127
  start: number;     // ticks from the start of the piece
  duration: number;  // ticks, > 0
  bar: number;       // 1-based bar number
  voice: number;     // 1-based voice within the hand
  finger?: number;   // 1..5 when assigned
}

export type BarStatus = "ok" | "repaired" | "needs-review";

export interface Bar {
  number: number;     // 1-based
  start: number;      // ticks
  expected: number;   // ticks implied by the time signature
  written: number;    // ticks actually present (per hand, the larger of the two)
  status: BarStatus;
}

export interface Score {
  title: string;
  timeSignature: TimeSignature; // first signature; later changes appear in Bar.expected
  keyFifths: number;            // key signature at start, -7..7
  tempoBpm: number;             // quarter notes per minute
  notes: Note[];                // sorted by start, then hand, then midi
  bars: Bar[];
}

export interface FingeringFlag { noteId: string; reason: "stretch" | "shift" | "crossing" | "thumb-on-black" }
export interface FingeringResult {
  fingers: Record<string, number>; // noteId -> 1..5
  flags: FingeringFlag[];
  cost: number;                    // total, lower is easier
}
