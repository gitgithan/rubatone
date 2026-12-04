// MusicXML <-> Score. Pure: no I/O, clock, or globals.
import { XMLParser } from "fast-xml-parser";
import { PPQ } from "../types";
import type { Bar, Hand, Note, Score, TimeSignature } from "../types";

export class ScoreParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoreParseError";
  }
}

// ---- preserveOrder tree helpers ----
type Item = Record<string, unknown>;
const ATTR = ":@";

function tagOf(item: Item): string | undefined {
  return Object.keys(item).find((k) => k !== ATTR);
}
function kids(item: Item): Item[] {
  const t = tagOf(item);
  const v = t ? item[t] : undefined;
  return Array.isArray(v) ? (v as Item[]).filter((x) => x && typeof x === "object") : [];
}
function attr(item: Item, name: string): string | undefined {
  const a = item[ATTR] as Record<string, unknown> | undefined;
  const v = a?.["@_" + name];
  return v === undefined ? undefined : String(v);
}
function child(item: Item, name: string): Item | undefined {
  return kids(item).find((k) => tagOf(k) === name);
}
function children(item: Item, name: string): Item[] {
  return kids(item).filter((k) => tagOf(k) === name);
}
function text(item: Item | undefined): string | undefined {
  if (!item) return undefined;
  const k = kids(item).find((c) => "#text" in c);
  return k ? String(k["#text"]).trim() : undefined;
}
function num(item: Item | undefined): number | undefined {
  const t = text(item);
  if (t === undefined || t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}
function findFirst(item: Item, pred: (i: Item) => boolean): Item | undefined {
  if (pred(item)) return item;
  for (const k of kids(item)) {
    const r = findFirst(k, pred);
    if (r) return r;
  }
  return undefined;
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

interface RawNote { hand: Hand; midi: number; start: number; duration: number; voice: number; tiedIn?: boolean }
interface RawMeasure { notes: RawNote[]; written: number; ts?: TimeSignature }

function parsePart(part: Item, partIndex: number, meta: { fifths?: number; ts?: TimeSignature; tempo?: number }): RawMeasure[] {
  const out: RawMeasure[] = [];
  let divisions = 1;
  const ticks = (d: number) => (d * PPQ) / divisions;
  for (const m of children(part, "measure")) {
    const notes: RawNote[] = [];
    let cursor = 0;
    let prevStart = 0;
    let maxEnd = 0;
    let ts: TimeSignature | undefined;
    for (const el of kids(m)) {
      const t = tagOf(el);
      if (t === "attributes") {
        const d = num(child(el, "divisions"));
        if (d !== undefined) {
          if (d <= 0) throw new ScoreParseError("divisions must be positive");
          divisions = d;
        }
        const key = child(el, "key");
        const f = num(key && child(key, "fifths"));
        if (f !== undefined && meta.fifths === undefined && partIndex === 0) meta.fifths = f;
        const time = child(el, "time");
        const b = num(time && child(time, "beats"));
        const bt = num(time && child(time, "beat-type"));
        if (b !== undefined && bt !== undefined && b > 0 && bt > 0) {
          ts = { beats: b, beatType: bt };
          if (!meta.ts && partIndex === 0) meta.ts = ts;
        }
      } else if (t === "backup") {
        cursor = Math.max(0, cursor - Math.round(ticks(num(child(el, "duration")) ?? 0)));
      } else if (t === "forward") {
        cursor += Math.round(ticks(num(child(el, "duration")) ?? 0));
        maxEnd = Math.max(maxEnd, cursor);
      } else if (t === "note") {
        if (child(el, "grace")) continue;
        const durRaw = num(child(el, "duration"));
        if (durRaw === undefined) continue;
        const dur = Math.max(1, Math.round(ticks(durRaw)));
        const isChord = !!child(el, "chord");
        const start = isChord ? prevStart : cursor;
        const staff = num(child(el, "staff"));
        const hand: Hand = staff !== undefined ? (staff >= 2 ? "L" : "R") : partIndex >= 1 ? "L" : "R";
        if (!isChord) {
          prevStart = cursor;
          cursor += dur;
        }
        maxEnd = Math.max(maxEnd, start + dur);
        if (child(el, "rest")) continue;
        const p = child(el, "pitch");
        if (!p) continue; // unpitched
        const step = STEP[text(child(p, "step")) ?? ""];
        const oct = num(child(p, "octave"));
        if (step === undefined || oct === undefined) throw new ScoreParseError("bad pitch");
        const midi = 12 * (oct + 1) + step + (num(child(p, "alter")) ?? 0);
        if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new ScoreParseError("pitch out of range");
        const tiedStop = children(el, "tie").some((x) => attr(x, "type") === "stop");
        if (tiedStop) {
          let found: RawNote | undefined;
          for (let i = notes.length - 1; i >= 0; i--) {
            const n = notes[i]!;
            if (n.hand === hand && n.midi === midi && n.start + n.duration === start) { found = n; break; }
          }
          if (found) { found.duration += dur; continue; }
        }
        // tiedIn: a tie that continues a note from an earlier bar; joined when bars are assembled.
        notes.push({ hand, midi, start, duration: dur, voice: Math.max(1, Math.trunc(num(child(el, "voice")) ?? 1)), ...(tiedStop ? { tiedIn: true } : {}) });
      } else if (t === "sound" && meta.tempo === undefined) {
        const tp = Number(attr(el, "tempo"));
        if (Number.isFinite(tp) && tp > 0) meta.tempo = tp;
      } else if (t === "direction" && meta.tempo === undefined) {
        const s = findFirst(el, (i) => tagOf(i) === "sound" && attr(i, "tempo") !== undefined);
        const tp = s ? Number(attr(s, "tempo")) : NaN;
        const pm = findFirst(el, (i) => tagOf(i) === "per-minute");
        const pmv = num(pm);
        if (Number.isFinite(tp) && tp > 0) meta.tempo = tp;
        else if (pmv !== undefined && pmv > 0) meta.tempo = pmv;
      }
    }
    out.push({ notes, written: maxEnd, ts });
  }
  return out;
}

export function parseMusicXML(xml: string, title?: string): Score {
  try {
    if (typeof xml !== "string") throw new ScoreParseError("input must be a string");
    const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "@_", trimValues: true });
    const tree = parser.parse(xml) as Item[];
    const root = tree.find((n) => tagOf(n) === "score-partwise");
    if (!root) throw new ScoreParseError("not a score-partwise MusicXML document");
    const parts = children(root, "part");
    if (parts.length === 0) throw new ScoreParseError("no <part> found");
    const meta: { fifths?: number; ts?: TimeSignature; tempo?: number } = {};
    const perPart = parts.map((p, i) => parsePart(p, i, meta));
    const barCount = Math.max(...perPart.map((m) => m.length));
    if (barCount === 0) throw new ScoreParseError("no measures found");

    const bars: Bar[] = [];
    const notes: Note[] = [];
    let curTs: TimeSignature = meta.ts ?? { beats: 4, beatType: 4 };
    let offset = 0;
    for (let i = 0; i < barCount; i++) {
      const rows = perPart.map((m) => m[i]).filter((x): x is RawMeasure => !!x);
      const own = perPart[0]?.[i]?.ts;
      if (own) curTs = own;
      const expected = Math.round((curTs.beats * PPQ * 4) / curTs.beatType);
      const written = Math.max(0, ...rows.map((r) => r.written));
      const ok = written === expected || (i === 0 && written < expected && written > 0);
      bars.push({ number: i + 1, start: offset, expected, written, status: ok ? "ok" : "needs-review" });
      for (const r of rows) for (const n of r.notes) {
        const start = offset + n.start;
        if (n.tiedIn) { // join a note tied over the barline to the note it continues
          const prev = notes.find((p) => p.hand === n.hand && p.midi === n.midi && p.start + p.duration === start);
          if (prev) { prev.duration += n.duration; continue; }
        }
        notes.push({ id: "", hand: n.hand, midi: n.midi, start, duration: n.duration, bar: i + 1, voice: n.voice });
      }
      offset += written;
    }
    sortNotes(notes);
    notes.forEach((n, i) => { n.id = `n${i}`; });
    return {
      title: title ?? text(findFirst(root, (i) => tagOf(i) === "work-title")) ?? "Untitled",
      timeSignature: meta.ts ?? { beats: 4, beatType: 4 },
      keyFifths: Math.max(-7, Math.min(7, Math.trunc(meta.fifths ?? 0))),
      tempoBpm: meta.tempo ?? 90,
      notes,
      bars,
    };
  } catch (e) {
    if (e instanceof ScoreParseError) throw e;
    throw new ScoreParseError(e instanceof Error ? e.message : "invalid MusicXML");
  }
}

function sortNotes(notes: Note[]): void {
  notes.sort((a, b) => a.start - b.start || (a.hand === b.hand ? 0 : a.hand === "L" ? 1 : -1) || a.midi - b.midi);
}

export function concatScores(scores: Score[]): Score {
  if (scores.length === 0) throw new ScoreParseError("nothing to concatenate");
  const first = scores[0]!;
  const bars: Bar[] = [];
  const notes: Note[] = [];
  let offset = 0;
  let barOffset = 0;
  for (const s of scores) {
    for (const b of s.bars) bars.push({ ...b, number: b.number + barOffset, start: b.start + offset });
    for (const n of s.notes) notes.push({ ...n, start: n.start + offset, bar: n.bar + barOffset });
    const last = s.bars[s.bars.length - 1];
    offset += last ? last.start + last.written : 0;
    barOffset += s.bars.length;
  }
  sortNotes(notes);
  notes.forEach((n, i) => { n.id = `n${i}`; });
  return { ...first, notes, bars };
}

// ---- writer (minimal; one time signature for the whole piece) ----
const NAMES: [string, number][] = [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];

export function toMusicXML(score: Score): string {
  const o: string[] = [];
  o.push(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${esc(score.title)}</work-title></work>`);
  o.push(`<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">`);
  for (const bar of score.bars) {
    o.push(`<measure number="${bar.number}">`);
    if (bar.number === score.bars[0]?.number) {
      o.push(`<attributes><divisions>${PPQ}</divisions><key><fifths>${score.keyFifths}</fifths></key><time><beats>${score.timeSignature.beats}</beats><beat-type>${score.timeSignature.beatType}</beat-type></time><staves>2</staves></attributes>`);
      o.push(`<direction><sound tempo="${score.tempoBpm}"/></direction>`);
    }
    let cursor = 0;
    for (const hand of ["R", "L"] as const) {
      if (hand === "L" && cursor > 0) { o.push(`<backup><duration>${cursor}</duration></backup>`); cursor = 0; }
      const mine = score.notes.filter((n) => n.bar === bar.number && n.hand === hand);
      const starts = [...new Set(mine.map((n) => n.start))].sort((a, b) => a - b);
      for (const s of starts) {
        const rel = s - bar.start;
        if (rel > cursor) o.push(`<forward><duration>${rel - cursor}</duration></forward>`);
        else if (rel < cursor) o.push(`<backup><duration>${cursor - rel}</duration></backup>`);
        const group = mine.filter((n) => n.start === s);
        group.forEach((n, i) => {
          const [step, alter] = NAMES[n.midi % 12]!;
          o.push(`<note>${i > 0 ? "<chord/>" : ""}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(n.midi / 12) - 1}</octave></pitch><duration>${n.duration}</duration><voice>${n.voice}</voice><staff>${hand === "R" ? 1 : 2}</staff></note>`);
        });
        cursor = rel + group[0]!.duration;
      }
    }
    if (cursor < bar.written) o.push(`<forward><duration>${bar.written - cursor}</duration></forward>`);
    o.push(`</measure>`);
  }
  o.push(`</part></score-partwise>`);
  return o.join("");
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
