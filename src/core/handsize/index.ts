// Real-size piano geometry and hand-size classification (R4.7). Pure: no DOM, no storage.
import type { HandSize } from "../types";

export const CARD_MM = 85.6;     // ISO/IEC 7810 ID-1 card width
export const WHITE_MM = 23.5;    // white key width; 7 white keys = one octave of about 165 mm
export const BLACK_MM = 13.7;    // black key width
export const WHITE_LEN_MM = 110; // drawn length (shortened to fit laptop screens; only widths are real)
export const BLACK_LEN_MM = 68;

const WHITE_STEPS = [0, 2, 4, 5, 7, 9, 11];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export interface KeyGeom { semitone: number; name: string; black: boolean; xMm: number; widthMm: number }

/** Screen pixels per millimetre, from the on-screen width (px) that matched a bank card. */
export function pxPerMm(cardPx: number): number {
  if (!Number.isFinite(cardPx) || cardPx <= 0) throw new RangeError("card width must be a positive number of pixels");
  return cardPx / CARD_MM;
}

/** White keys from C (semitone 0) up to and including `top` (a white key's semitone). */
function whiteIndex(semitone: number): number {
  const oct = Math.floor(semitone / 12), step = semitone % 12;
  const i = WHITE_STEPS.indexOf(step);
  if (i < 0) throw new RangeError(`semitone ${semitone} is a black key`);
  return oct * 7 + i;
}

/** Key layout in millimetres from C up to `topSemitone` (default 16: the E a tenth above). */
export function keyboardGeometry(topSemitone = 16): KeyGeom[] {
  const keys: KeyGeom[] = [];
  for (let s = 0; s <= topSemitone; s++) {
    const step = s % 12, name = NAMES[step]! + (Math.floor(s / 12) > 0 ? "'" : "");
    if (WHITE_STEPS.includes(step)) keys.push({ semitone: s, name, black: false, xMm: whiteIndex(s) * WHITE_MM, widthMm: WHITE_MM });
    else keys.push({ semitone: s, name, black: true, xMm: (whiteIndex(s - 1) + 1) * WHITE_MM - BLACK_MM / 2, widthMm: BLACK_MM });
  }
  return keys;
}

/** Total drawn width (mm) of the keyboard up to `topSemitone`, which must be a white key. */
export function keyboardWidthMm(topSemitone = 16): number {
  return (whiteIndex(topSemitone) + 1) * WHITE_MM;
}

/** Hand size from the widest comfortable reach in semitones: ninth (14) is medium, tenth (16) is large. */
export function sizeFromReach(semitones: number): HandSize {
  if (semitones >= 16) return "large";
  if (semitones >= 14) return "medium";
  return "small";
}

/** Outer-edge distance in mm from the left edge of C to the right edge of the reached key. */
export function reachMm(semitone: number): number {
  const k = keyboardGeometry(Math.max(semitone, 0)).find((g) => g.semitone === semitone)!;
  return k.xMm + k.widthMm;
}

export const REACH_MARKERS: { semitone: number; label: string; size: HandSize }[] = [
  { semitone: 12, label: "Octave", size: "small" },
  { semitone: 14, label: "Ninth", size: "medium" },
  { semitone: 16, label: "Tenth", size: "large" },
];
