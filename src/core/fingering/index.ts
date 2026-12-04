// Fingering search: Viterbi over onset groups, one hand at a time. Pure and deterministic.
import type { FingeringFlag, FingeringResult, Hand, HandSize, Note } from "../types";

/**
 * Span per finger pair in semitones for a medium hand, in the style of Parncutt et al. (1997).
 * `comfort` is the span that costs nothing, `max` the practical maximum. A chord may not exceed
 * `max` (hard limit, with a stretch fallback). See .kiro/specs/fingering-finger-span/bugfix.md.
 * Real hands are not linear in finger distance: the thumb pairs span far more than the others.
 */
const SPAN: Record<string, { comfort: number; max: number }> = {
  "1-2": { comfort: 8, max: 10 }, "1-3": { comfort: 10, max: 12 }, "1-4": { comfort: 11, max: 13 }, "1-5": { comfort: 12, max: 14 },
  "2-3": { comfort: 3, max: 4 }, "2-4": { comfort: 5, max: 6 }, "2-5": { comfort: 7, max: 9 },
  "3-4": { comfort: 2, max: 3 }, "3-5": { comfort: 4, max: 6 }, "4-5": { comfort: 2, max: 3 },
};
/** Hand size scale in percent. Larger hands never get a smaller span. */
const SCALE: Record<HandSize, number> = { small: 85, medium: 100, large: 115 };

/** Practical maximum span between two different fingers, whole semitones. */
export function maxSpan(fa: number, fb: number, size: HandSize): number {
  return Math.round((SPAN[`${Math.min(fa, fb)}-${Math.max(fa, fb)}`]!.max * SCALE[size]) / 100);
}
/** Comfortable span between two different fingers. Not rounded. */
export function comfortSpan(fa: number, fb: number, size: HandSize): number {
  return (SPAN[`${Math.min(fa, fb)}-${Math.max(fa, fb)}`]!.comfort * SCALE[size]) / 100;
}

export const WEIGHTS = {
  comfortExcess: 1,      // per semitone beyond the comfortable span of the finger pair
  naturalExcess: 6,      // per semitone beyond the practical span of the finger pair (single notes)
  chordComfortExcess: 60, // per semitone a chord pair is beyond its comfortable span
  chordOverReach: 40,    // per semitone a chord pair is beyond its practical span (fallback only)
  crossingOther: 12,     // crossing that does not involve the thumb, or finger 5 against the thumb
  thumbCross: 2,         // thumb-under / finger-over-thumb
  thumbCrossFar: 1.5,    // per semitone a thumb crossing covers beyond 5
  thumbCrossEdge: 2,     // thumb crossing from/to finger 5 or 2 (less natural than 3 or 4)
  thumbOnBlack: 5,
  sameFingerMove: 8,     // same finger, different pitch
  repeatedNoteSwitch: 1, // same pitch, different finger
  tooCompact: 1.5,       // per finger step more than semitones (e.g. 1 to 5 on a second)
  fingerSkip: 3,         // per finger skipped on a step of 2 semitones or less
  shift: 6,              // jump of more than 12 semitones, or 12 on the same finger
  shiftPerSemitone: 1,
} as const;

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number) => BLACK.has(((m % 12) + 12) % 12);

interface Group { notes: Note[]; extra: Note[] }
interface Cost { cost: number; flags: Array<[Note, FingeringFlag["reason"]]> }

function pairCost(a: Note, fa: number, b: Note, fb: number, hand: Hand, size: HandSize): Cost {
  const flags: Cost["flags"] = [];
  let cost = 0;
  const d = b.midi - a.midi;
  const ad = Math.abs(d);
  const df = fb - fa;
  const dir = hand === "R" ? 1 : -1;
  if (ad > 12 || (ad === 12 && df === 0)) { cost += WEIGHTS.shift + WEIGHTS.shiftPerSemitone * (ad - 12); flags.push([b, "shift"]); }
  if (d === 0) {
    if (df !== 0) cost += WEIGHTS.repeatedNoteSwitch;
    return { cost, flags };
  }
  if (df === 0) { cost += WEIGHTS.sameFingerMove; return { cost, flags }; }
  const crossing = Math.sign(df) * dir !== Math.sign(d);
  if (crossing) {
    if (fa === 1 || fb === 1) {
      const other = fa === 1 ? fb : fa;
      cost += WEIGHTS.thumbCross + (other === 5 || other === 2 ? WEIGHTS.thumbCrossEdge : 0)
        + WEIGHTS.thumbCrossFar * Math.max(0, ad - 5);
      // Finger 5 against the thumb is not a normal crossing: charge and flag it like any other.
      if (other === 5) { cost += WEIGHTS.crossingOther; flags.push([b, "crossing"]); }
    } else {
      cost += WEIGHTS.crossingOther;
      flags.push([b, "crossing"]);
    }
    const mx = maxSpan(fa, fb, size);
    if (ad > mx) { cost += WEIGHTS.naturalExcess * (ad - mx); flags.push([b, "stretch"]); }
    return { cost, flags };
  }
  const mx = maxSpan(fa, fb, size);
  cost += WEIGHTS.comfortExcess * Math.max(0, ad - comfortSpan(fa, fb, size));
  cost += WEIGHTS.naturalExcess * Math.max(0, ad - mx);
  if (ad > mx) flags.push([b, "stretch"]);
  if (ad < Math.abs(df)) cost += WEIGHTS.tooCompact * (Math.abs(df) - ad);
  // A step of a tone or less belongs to the next finger. Skipping fingers there drifts the hand.
  if (ad <= 2 && Math.abs(df) > 1) cost += WEIGHTS.fingerSkip * (Math.abs(df) - 1);
  return { cost, flags };
}

function chordCost(notes: Note[], fingers: number[], size: HandSize): Cost {
  const flags: Cost["flags"] = [];
  let cost = 0;
  const n = notes.length;
  for (let i = 0; i < n; i++) {
    const nt = notes[i]!;
    if (fingers[i] === 1 && isBlack(nt.midi)) { cost += WEIGHTS.thumbOnBlack; flags.push([nt, "thumb-on-black"]); }
  }
  // Every pair of notes in the chord, not only the outer two.
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = notes[i]!, b = notes[j]!;
    const fa = fingers[i]!, fb = fingers[j]!;
    if (fa === fb) continue;
    const span = b.midi - a.midi;
    cost += WEIGHTS.chordComfortExcess * Math.max(0, span - comfortSpan(fa, fb, size));
    const over = span - maxSpan(fa, fb, size);
    if (over > 0) { cost += WEIGHTS.chordOverReach * over; flags.push([a, "stretch"], [b, "stretch"]); }
  }
  return { cost, flags };
}

function combos(k: number): number[][] {
  const out: number[][] = [];
  const rec = (start: number, cur: number[]) => {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (let f = start; f <= 5; f++) { cur.push(f); rec(f + 1, cur); cur.pop(); }
  };
  rec(1, []);
  return out;
}
const COMBOS = [0, 1, 2, 3, 4, 5].map(combos);

function buildGroups(notes: Note[], hand: Hand): Group[] {
  const byStart = new Map<number, Note[]>();
  for (const n of notes) {
    const g = byStart.get(n.start);
    if (g) g.push(n); else byStart.set(n.start, [n]);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  return starts.map((st) => {
    const g = byStart.get(st)!.slice().sort((x, y) => x.midi - y.midi || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    // Only five notes can be searched. The rest get a finger and a flag after the search.
    return hand === "R" ? { notes: g.slice(-5), extra: g.slice(0, -5) } : { notes: g.slice(0, 5), extra: g.slice(5) };
  });
}

/** Finger states for a group, in pitch order. RH: fingers rise with pitch. LH: they fall. */
function statesFor(g: Group, hand: Hand, fixed: Record<string, number>, size: HandSize): number[][] {
  const all = COMBOS[g.notes.length]!.map((c) => (hand === "R" ? c : c.slice().reverse()));
  const ok = all.filter((s) => g.notes.every((n, i) => fixed[n.id] === undefined || fixed[n.id] === s[i]));
  const pool = ok.length > 0 ? ok : all;
  // Hard limit: no pair of fingers may span more than its practical maximum. If no state fits,
  // keep them all. chordCost then charges the excess and flags a stretch.
  const fits = pool.filter((s) => g.notes.every((a, i) => g.notes.every((b, j) =>
    j <= i || s[i] === s[j] || b.midi - a.midi <= maxSpan(s[i]!, s[j]!, size))));
  return fits.length > 0 ? fits : pool;
}

/**
 * A segment is a run of groups searched as one Viterbi step. Each option gives one finger state
 * per group. Most segments are a single group. A five-finger window (see `windowSegment`) is a
 * run of single notes whose options keep the hand in one position.
 */
interface Segment { start: number; end: number; options: number[][][] }

/** Longest span of single notes that five fingers cover without moving (4 semitones). */
const WINDOW_SPAN = 4;

/**
 * Five-finger window: three or more consecutive single notes within WINDOW_SPAN semitones whose
 * thumb note (lowest for RH, highest for LH) is a white key. Every option maps the distinct
 * pitches to fingers in pitch order, so the hand stays in one position and never crosses or
 * reuses a finger on another pitch. A first-order search cannot see this: it only compares
 * consecutive notes, so 1-3-1 on C-E-D costs the same as 1-3-2. A black thumb note is left to the
 * normal search, where crossing the thumb to avoid it (chromatic 3-1) is accepted.
 */
function windowSegment(groups: Group[], from: number, hand: Hand, fixed: Record<string, number>): Segment | null {
  const single = (g: Group) => g.notes.length === 1 && g.extra.length === 0;
  if (!single(groups[from]!)) return null;
  let lo = groups[from]!.notes[0]!.midi, hi = lo, end = from;
  while (end + 1 < groups.length && single(groups[end + 1]!)) {
    const m = groups[end + 1]!.notes[0]!.midi;
    if (Math.max(hi, m) - Math.min(lo, m) > WINDOW_SPAN) break;
    lo = Math.min(lo, m); hi = Math.max(hi, m); end++;
  }
  if (end - from + 1 < 3 || lo === hi || isBlack(hand === "R" ? lo : hi)) return null;
  const pitches = [...new Set(groups.slice(from, end + 1).map((g) => g.notes[0]!.midi))].sort((x, y) => x - y);
  const options: number[][][] = [];
  for (const c of COMBOS[pitches.length]!) {
    const fs = hand === "R" ? c : c.slice().reverse();
    const fingerOf = new Map(pitches.map((p, i) => [p, fs[i]!]));
    const opt = groups.slice(from, end + 1).map((g) => [fingerOf.get(g.notes[0]!.midi)!]);
    const ok = groups.slice(from, end + 1).every((g, i) => {
      const f = fixed[g.notes[0]!.id];
      return f === undefined || f === opt[i]![0];
    });
    if (ok) options.push(opt);
  }
  return options.length > 0 ? { start: from, end, options } : null;
}

function buildSegments(groups: Group[], hand: Hand, fixed: Record<string, number>, size: HandSize): Segment[] {
  const segs: Segment[] = [];
  for (let gi = 0; gi < groups.length;) {
    const w = windowSegment(groups, gi, hand, fixed);
    if (w) { segs.push(w); gi = w.end + 1; continue; }
    segs.push({ start: gi, end: gi, options: statesFor(groups[gi]!, hand, fixed, size).map((st) => [st]) });
    gi++;
  }
  return segs;
}

function nearest(ns: Note[], midi: number): number {
  let best = 0;
  ns.forEach((n, i) => { if (Math.abs(n.midi - midi) < Math.abs(ns[best]!.midi - midi)) best = i; });
  return best;
}

function transition(pg: Group, ps: number[], g: Group, s: number[], hand: Hand, size: HandSize): Cost {
  const pairs: Array<[number, number]> = [[0, 0]];
  const pl = pg.notes.length - 1, nl = g.notes.length - 1;
  if (pl > 0 && nl === 0) {
    // Chord to single note: the hand moves from the chord note nearest in pitch.
    pairs.length = 0;
    pairs.push([nearest(pg.notes, g.notes[0]!.midi), 0]);
  } else if (nl > 0 && pl === 0) {
    pairs.length = 0;
    pairs.push([0, nearest(g.notes, pg.notes[0]!.midi)]);
  } else if (pl > 0 || nl > 0) pairs.push([pl, nl]);
  let cost = 0;
  const flags: Cost["flags"] = [];
  for (const [i, j] of pairs) {
    const c = pairCost(pg.notes[i]!, ps[i]!, g.notes[j]!, s[j]!, hand, size);
    cost += c.cost;
    flags.push(...c.flags);
  }
  return { cost, flags };
}

export function assignFingering(
  notes: Note[], hand: Hand, size: HandSize, fixed: Record<string, number> = {},
): FingeringResult {
  const groups = buildGroups(notes, hand);
  if (groups.length === 0) return { fingers: {}, flags: [], cost: 0 };
  const segs = buildSegments(groups, hand, fixed, size);
  // Cost inside a segment option: each group's own chord cost plus transitions between its groups.
  const inner = segs.map((sg) => sg.options.map((opt) => {
    let c = 0;
    for (let k = 0; k < opt.length; k++) {
      const gi = sg.start + k;
      c += chordCost(groups[gi]!.notes, opt[k]!, size).cost;
      if (k > 0) c += transition(groups[gi - 1]!, opt[k - 1]!, groups[gi]!, opt[k]!, hand, size).cost;
    }
    return c;
  }));
  let prev = inner[0]!.slice();
  const back: number[][] = [[]];
  for (let si = 1; si < segs.length; si++) {
    const ps = segs[si - 1]!, cs = segs[si]!;
    const cur: number[] = [];
    const bp: number[] = [];
    for (let oi = 0; oi < cs.options.length; oi++) {
      const first = cs.options[oi]![0]!;
      let best = Infinity, bi = 0;
      for (let pi = 0; pi < ps.options.length; pi++) {
        const last = ps.options[pi]![ps.options[pi]!.length - 1]!;
        const t = prev[pi]! + transition(groups[ps.end]!, last, groups[cs.start]!, first, hand, size).cost;
        if (t < best) { best = t; bi = pi; }
      }
      cur.push(best + inner[si]![oi]!);
      bp.push(bi);
    }
    back.push(bp);
    prev = cur;
  }
  let bi = 0;
  for (let i = 1; i < prev.length; i++) if (prev[i]! < prev[bi]!) bi = i;
  const total = prev[bi]!;
  const chosen: number[][] = new Array(groups.length);
  for (let si = segs.length - 1; si >= 0; si--) {
    const sg = segs[si]!;
    sg.options[bi]!.forEach((st, k) => { chosen[sg.start + k] = st; });
    bi = back[si]![bi] ?? 0;
  }

  const fingers: Record<string, number> = {};
  const flags: FingeringFlag[] = [];
  const seen = new Set<string>();
  const addFlags = (fl: Cost["flags"]) => {
    for (const [n, reason] of fl) {
      const key = n.id + "|" + reason;
      if (!seen.has(key)) { seen.add(key); flags.push({ noteId: n.id, reason }); }
    }
  };
  groups.forEach((g, gi) => {
    const s = chosen[gi]!;
    g.notes.forEach((n, i) => { fingers[n.id] = s[i]!; });
    addFlags(chordCost(g.notes, s, size).flags);
    // Notes beyond five: reuse the thumb (the outer finger next to them) and flag a stretch.
    for (const n of g.extra) { fingers[n.id] = s[hand === "R" ? 0 : g.notes.length - 1]!; addFlags([[n, "stretch"]]); }
    if (gi > 0) addFlags(transition(groups[gi - 1]!, chosen[gi - 1]!, g, s, hand, size).flags);
  });
  return { fingers, flags, cost: total };
}

export function fingerScore(notes: Note[], size: HandSize, fixed: Record<string, number> = {}): Record<Hand, FingeringResult> {
  return {
    L: assignFingering(notes.filter((n) => n.hand === "L"), "L", size, fixed),
    R: assignFingering(notes.filter((n) => n.hand === "R"), "R", size, fixed),
  };
}
