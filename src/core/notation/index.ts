// MusicXML for display (R3, R4.2): the full score with the current layer's notes in ink and fingered,
// and the masked notes in grey, so learners see the main line and where the complexity comes from. Pure.
import { PPQ, type Score } from "../types";

const NAMES: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]];
const NAMES_SHARP: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
export const MASKED_COLOR = "#B8B2A7";
const TYPES: [number, string, boolean][] = [
  [4 * PPQ, "whole", false], [3 * PPQ, "half", true], [2 * PPQ, "half", false], [1.5 * PPQ, "quarter", true],
  [PPQ, "quarter", false], [0.75 * PPQ, "eighth", true], [PPQ / 2, "eighth", false], [PPQ / 4, "16th", false], [PPQ / 8, "32nd", false],
];
/** Note type for a duration in ticks, or null if it is not a plain or dotted value. */
export function noteType(ticks: number): { type: string; dot: boolean } | null {
  const hit = TYPES.find(([t]) => Math.abs(t - ticks) < 1);
  return hit ? { type: hit[1], dot: hit[2] } : null;
}

export interface NotationOptions { shown: Set<string>; fingers: Record<string, number>; maskedColor?: string }

export function toNotationXML(score: Score, { shown, fingers, maskedColor = MASKED_COLOR }: NotationOptions): string {
  const spell = score.keyFifths >= 0 ? NAMES_SHARP : NAMES;
  const o: string[] = [];
  o.push(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">`);
  score.bars.forEach((bar, bi) => {
    o.push(`<measure number="${bar.number}">`);
    if (bi === 0) {
      o.push(`<attributes><divisions>${PPQ}</divisions><key><fifths>${score.keyFifths}</fifths></key><time><beats>${score.timeSignature.beats}</beats><beat-type>${score.timeSignature.beatType}</beat-type></time><staves>2</staves>`
        + `<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`);
    }
    let cursor = 0;
    (["R", "L"] as const).forEach((hand, hi) => {
      if (hi === 1 && cursor > 0) { o.push(`<backup><duration>${cursor}</duration></backup>`); cursor = 0; }
      const mine = score.notes.filter((n) => n.bar === bar.number && n.hand === hand);
      const staff = hand === "R" ? 1 : 2;
      if (mine.length === 0) { // a whole-bar rest keeps the staff readable
        o.push(`<note><rest measure="yes"/><duration>${bar.expected}</duration><voice>${staff * 4 - 3}</voice><staff>${staff}</staff></note>`);
        cursor = bar.expected;
        return;
      }
      for (const s of [...new Set(mine.map((n) => n.start))].sort((a, b) => a - b)) {
        const rel = s - bar.start;
        if (rel > cursor) {
          const gap = rel - cursor, t = noteType(gap);
          o.push(t ? `<note><rest/><duration>${gap}</duration><voice>${staff * 4 - 3}</voice><type>${t.type}</type>${t.dot ? "<dot/>" : ""}<staff>${staff}</staff></note>` : `<forward><duration>${gap}</duration></forward>`);
        } else if (rel < cursor) o.push(`<backup><duration>${cursor - rel}</duration></backup>`);
        const group = mine.filter((n) => n.start === s).sort((a, b) => a.midi - b.midi);
        group.forEach((n, i) => {
          const [step, alter] = spell[n.midi % 12]!, t = noteType(n.duration), on = shown.has(n.id), f = fingers[n.id];
          o.push(`<note${on ? "" : ` color="${maskedColor}"`}>${i > 0 ? "<chord/>" : ""}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(n.midi / 12) - 1}</octave></pitch>`
            + `<duration>${n.duration}</duration><voice>${staff * 4 - 3 + Math.min(n.voice - 1, 3)}</voice>${t ? `<type>${t.type}</type>${t.dot ? "<dot/>" : ""}` : ""}<staff>${staff}</staff>`
            + (on && f ? `<notations><technical><fingering placement="${hand === "R" ? "above" : "below"}">${f}</fingering></technical></notations>` : "")
            + `</note>`);
        });
        cursor = rel + group[0]!.duration;
      }
    });
    o.push(`</measure>`);
  });
  o.push(`</part></score-partwise>`);
  return o.join("");
}
