// Computer-keyboard to finger mapping (R5.1). Home row plus a Space bar shared by both thumbs.
import type { Hand } from "../types";

export interface KeyFinger { hand: Hand | "both"; finger: number; label: string }

export const KEYMAP: Record<string, KeyFinger> = {
  KeyA: { hand: "L", finger: 5, label: "A" },
  KeyS: { hand: "L", finger: 4, label: "S" },
  KeyD: { hand: "L", finger: 3, label: "D" },
  KeyF: { hand: "L", finger: 2, label: "F" },
  Space: { hand: "both", finger: 1, label: "Space" },
  KeyJ: { hand: "R", finger: 2, label: "J" },
  KeyK: { hand: "R", finger: 3, label: "K" },
  KeyL: { hand: "R", finger: 4, label: "L" },
  Semicolon: { hand: "R", finger: 5, label: ";" },
};

export const GAME_KEYS = Object.keys(KEYMAP);

/** The event.code a note is played with. Thumbs of both hands share Space. */
export function keyFor(hand: Hand, finger: number): string {
  if (finger === 1) return "Space";
  const hit = Object.entries(KEYMAP).find(([, k]) => k.hand === hand && k.finger === finger);
  if (!hit) throw new RangeError(`no key for ${hand} finger ${finger}`);
  return hit[0];
}
