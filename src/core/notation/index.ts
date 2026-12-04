// MusicXML for display (R3, R4.2, R9.1, R10): the full score with the current layer's notes in ink and fingered,
// masked notes in grey. Writes proper voices, ties across barlines and readable note values (including triplets). Pure.
import { PPQ, type Note, type Score } from "../types";

const FLAT: [string, number][] = [["C", 0], ["D", -1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["G", -1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]];
const SHARP: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
export const MASKED_COLOR = "#B8B2A7";
export const HIGHLIGHT_COLOR = "#C2410C";
export const ADDED_COLOR = HIGHLIGHT_COLOR;
export const SELECTED_COLOR = "#1D4ED8";

export interface NoteValue { ticks: number; type: string; dot: boolean; triplet: boolean }
// Largest first; plain and dotted values before triplets so ordinary rhythms are never spelled as tuplets.
const VALUES: NoteValue[] = [
  [4, "whole", false], [3, "half", true], [2, "half", false], [1.5, "quarter", true], [1, "quarter", false],
  [0.75, "eighth", true], [0.5, "eighth", false], [0.375, "16th", true], [0.25, "16th", false], [0.125, "32nd", false],
].map(([q, type, dot]) => ({ ticks: (q as number) * PPQ, type: type as string, dot: dot as boolean, triplet: false }))
  .concat([[2 / 3, "quarter"], [1 / 3, "eighth"], [1 / 6, "16th"]].map(([q, type]) => ({ ticks: Math.round((q as number) * PPQ), type: type as string, dot: false, triplet: true })));

/** A single note value for a duration in ticks, or null. */
export function noteType(ticks: number): { type: string; dot: boolean } | null {
  const v = VALUES.find((x) => Math.abs(x.ticks - ticks) < 1);
  return v ? { type: v.type, dot: v.dot } : null;
}

/** Split a duration into note values that add up exactly (ties join them). Null if impossible. */
export function splitValues(ticks: number): NoteValue[] | null {
  const out: NoteValue[] = [];
  let left = ticks;
  const plain = VALUES.filter((v) => !v.triplet);
  // Whole multiples of a triplet unit are written as triplets; everything else greedily in plain values.
  for (const t of VALUES.filter((v) => v.triplet)) {
    if (left > 0 && Math.abs(left % (PPQ / 1)) > 0.5 && Math.abs(left % t.ticks) < 1 && plain.every((p) => Math.abs(left % p.ticks) > 0.5 || p.ticks > left)) {
      while (left >= t.ticks - 0.5) { out.push(t); left -= t.ticks; }
    }
  }
  for (const v of plain) while (left >= v.ticks - 0.5) { out.push(v); left -= v.ticks; }
  if (left > 0.5) {
    for (const v of VALUES.filter((x) => x.triplet)) while (left >= v.ticks - 0.5) { out.push(v); left -= v.ticks; }
  }
  return Math.abs(left) < 1 ? out : null;
}

interface Seg { note: Note; start: number; end: number; tieStop: boolean; tieStart: boolean }
export interface NotationOptions { shown: Set<string>; fingers: Record<string, number>; maskedColor?: string; highlight?: Set<string>; added?: Set<string>; selected?: string | null; title?: string; subtitle?: string }

/** Segments of each note inside one bar (a note held over a barline continues, tied, in the next bar). */
function segmentsIn(notes: Note[], barStart: number, barEnd: number): Seg[] {
  return notes
    .filter((n) => n.start < barEnd && n.start + n.duration > barStart)
    .map((n) => ({ note: n, start: Math.max(n.start, barStart), end: Math.min(n.start + n.duration, barEnd), tieStop: n.start < barStart, tieStart: n.start + n.duration > barEnd }));
}

/** Group segments into voices: same start and end share a chord; a voice never overlaps itself. */
function voicesOf(segs: Seg[]): Seg[][][] {
  const groups = new Map<string, Seg[]>();
  for (const s of [...segs].sort((a, b) => a.start - b.start || a.end - b.end || a.note.midi - b.note.midi)) {
    const k = `${s.start}:${s.end}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
  }
  const voices: { end: number; chords: Seg[][] }[] = [];
  for (const g of [...groups.values()].sort((a, b) => a[0]!.start - b[0]!.start || b[0]!.end - a[0]!.end)) {
    const v = voices.find((x) => x.end <= g[0]!.start) ?? (voices.push({ end: 0, chords: [] }), voices[voices.length - 1]!);
    v.chords.push(g); v.end = g[0]!.end;
  }
  return voices.map((v) => v.chords);
}

export function toNotationXML(score: Score, { shown, fingers, maskedColor = MASKED_COLOR, highlight, added, selected, title, subtitle }: NotationOptions): string {
  const spell = score.keyFifths >= 0 ? SHARP : FLAT;
  const o: string[] = [];
  const valueXml = (v: NoteValue) => `<type>${v.type}</type>${v.dot ? "<dot/>" : ""}${v.triplet ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" : ""}`;
  // Gaps are written as rests (hidden in the second and later voices) rather than <forward>,
  // because some renderers misplace the notes that follow a <forward>.
  const rest = (len: number, voice: number, staff: number, visible: boolean) => {
    const parts = splitValues(len);
    if (!parts) { o.push(`<forward><duration>${len}</duration><voice>${voice}</voice><staff>${staff}</staff></forward>`); return; }
    for (const v of parts) o.push(`<note${visible ? "" : ' print-object="no"'}><rest/><duration>${Math.round(v.ticks)}</duration><voice>${voice}</voice>${valueXml(v)}<staff>${staff}</staff></note>`);
  };
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const head = title ? `<work><work-title>${esc(title)}</work-title></work>${subtitle ? `<movement-title>${esc(subtitle)}</movement-title>` : ""}` : "";
  o.push(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">${head}<part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">`);
  // Clef per staff: the one that puts the hand's notes least far outside the staff (fewest ledger lines).
  // Treble staff spans D4-G5 (62-79) with a step of margin, bass F2-C4 (41-60).
  const outside = (h: "L" | "R", lo: number, hi: number) => score.notes.filter((n) => n.hand === h).reduce((a, n) => a + Math.max(0, lo - n.midi, n.midi - hi), 0);
  const clef = (h: "L" | "R") => {
    if (!score.notes.some((n) => n.hand === h)) return h === "R" ? "<sign>G</sign><line>2</line>" : "<sign>F</sign><line>4</line>";
    // Keep the hand's usual clef unless the other one needs less than half the ledger distance.
    const t = outside(h, 62, 79), b = outside(h, 41, 60);
    const treble = h === "R" ? !(b * 2 < t) : t * 2 < b;
    return treble ? "<sign>G</sign><line>2</line>" : "<sign>F</sign><line>4</line>";
  };
  score.bars.forEach((bar, bi) => {
    // A bar ends where the next one starts (machine-read bars can be short), so windows never overlap.
    const next = score.bars[bi + 1];
    const len = next ? Math.max(0, next.start - bar.start) : bar.expected;
    const barEnd = bar.start + len;
    o.push(`<measure number="${bar.number}">`);
    if (bi === 0) {
      o.push(`<attributes><divisions>${PPQ}</divisions><key><fifths>${score.keyFifths}</fifths></key><time><beats>${score.timeSignature.beats}</beats><beat-type>${score.timeSignature.beatType}</beat-type></time><staves>2</staves>`
        + `<clef number="1">${clef("R")}</clef><clef number="2">${clef("L")}</clef></attributes>`);
    }
    (["R", "L"] as const).forEach((hand, hi) => {
      const staff = hi + 1;
      if (hi === 1) o.push(`<backup><duration>${len}</duration></backup>`);
      const voices = voicesOf(segmentsIn(score.notes.filter((n) => n.hand === hand), bar.start, barEnd));
      if (voices.length === 0) {
        o.push(`<note><rest measure="yes"/><duration>${len}</duration><voice>${staff * 4 - 3}</voice><staff>${staff}</staff></note>`);
        return;
      }
      voices.slice(0, 4).forEach((chords, vi) => {
        const voice = staff * 4 - 3 + vi;
        if (vi > 0) o.push(`<backup><duration>${len}</duration></backup>`);
        let cursor = bar.start;
        for (const chord of chords) {
          const s0 = chord[0]!;
          if (s0.start > cursor) rest(s0.start - cursor, voice, staff, vi === 0);
          const parts = splitValues(s0.end - s0.start) ?? [{ ticks: s0.end - s0.start, type: "", dot: false, triplet: false }];
          let pos = s0.start - bar.start;
          parts.forEach((v, pi) => {
            // Triplets: mark the first and last note of each group of three so the "3" is drawn.
            const group = 3 * v.ticks;
            const tuplet = !v.triplet ? "" : `${Math.abs(pos % group) < 1 ? '<tuplet type="start" bracket="no"/>' : ""}${Math.abs((pos + v.ticks) % group) < 1 ? '<tuplet type="stop"/>' : ""}`;
            pos += v.ticks;
            chord.forEach((seg, ci) => {
              const n = seg.note, [step, alter] = spell[n.midi % 12]!, on = shown.has(n.id), f = fingers[n.id];
              const color = n.id === selected ? SELECTED_COLOR : !on ? maskedColor : highlight?.has(n.id) ? HIGHLIGHT_COLOR : added?.has(n.id) ? ADDED_COLOR : null;
              const tStop = pi > 0 || seg.tieStop, tStart = pi < parts.length - 1 || seg.tieStart;
              const ties = `${tStop ? '<tie type="stop"/>' : ""}${tStart ? '<tie type="start"/>' : ""}`;
              const tied = `${tStop ? '<tied type="stop"/>' : ""}${tStart ? '<tied type="start"/>' : ""}`;
              const finger = on && f && pi === 0 && !seg.tieStop ? `<technical><fingering placement="${hand === "R" ? "above" : "below"}"${color ? ` color="${color}"` : ""}>${f}</fingering></technical>` : "";
              o.push(`<note${color ? ` color="${color}"` : ""}>${ci > 0 ? "<chord/>" : ""}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(n.midi / 12) - 1}</octave></pitch>`
                + `<duration>${Math.round(v.ticks)}</duration>${ties}<voice>${voice}</voice>${v.type ? valueXml(v) : ""}${color ? `<notehead color="${color}">normal</notehead>` : ""}<staff>${staff}</staff>`
                + (tied || finger || (tuplet && ci === 0) ? `<notations>${tied}${ci === 0 ? tuplet : ""}${finger}</notations>` : "") + `</note>`);
            });
          });
          cursor = s0.end;
        }
        if (cursor < barEnd) rest(barEnd - cursor, voice, staff, vi === 0);
      });
    });
    o.push(`</measure>`);
  });
  o.push(`</part></score-partwise>`);
  return o.join("");
}

/**
 * A printable score of what is being practised: only the given notes (one layer, bar range and hands), every one
 * in ink with its finger, and a title. Bars keep their numbers from the original score.
 */
export function exportXML(score: Score, notes: Score["notes"], fingers: Record<string, number>, title: string, subtitle: string): string {
  const barNums = new Set(notes.map((n) => n.bar));
  const bars = score.bars.filter((b) => barNums.size === 0 || (b.number >= Math.min(...barNums) && b.number <= Math.max(...barNums)));
  const kept = { ...score, notes, bars };
  return toNotationXML(kept, { shown: new Set(notes.map((n) => n.id)), fingers, title, subtitle });
}
