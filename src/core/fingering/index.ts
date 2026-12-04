// Fingering search: Viterbi over onset groups, one hand at a time. Pure and deterministic.
import type { FingeringFlag, FingeringResult, Hand, HandSize, Note } from "../types";

export const REACH: Record<HandSize, number> = { small: 12, medium: 14, large: 16 };

export const WEIGHTS = {
  comfortExcess: 1,      // per semitone beyond the comfortable span (60% of natural)
  naturalExcess: 6,      // per semitone beyond the natural span for the finger pair
  chordOverReach: 40,    // per semitone a chord spans beyond the reach
  chordExtremes: 2,      // per semitone beyond natural span + 2 between a chord's outer fingers
  crossingOther: 12,     // crossing that does not involve the thumb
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

function natural(df: number, size: HandSize): number { return (REACH[size] * df) / 4; }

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
    } else {
      cost += WEIGHTS.crossingOther;
      flags.push([b, "crossing"]);
    }
    if (ad > REACH[size]) { cost += WEIGHTS.naturalExcess * (ad - REACH[size]); flags.push([b, "stretch"]); }
    return { cost, flags };
  }
  const nat = natural(Math.abs(df), size);
  const comfort = 0.6 * nat;
  cost += WEIGHTS.comfortExcess * Math.max(0, ad - comfort);
  cost += WEIGHTS.naturalExcess * Math.max(0, ad - nat);
  if (ad > nat + 1) flags.push([b, "stretch"]);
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
  if (n >= 2) {
    const lo = notes[0]!, hi = notes[n - 1]!;
    const span = hi.midi - lo.midi;
    const fdiff = Math.abs(fingers[n - 1]! - fingers[0]!);
    const reach = REACH[size];
    if (span > reach) { cost += WEIGHTS.chordOverReach * (span - reach); flags.push([hi, "stretch"]); }
    cost += WEIGHTS.chordExtremes * Math.max(0, span - (natural(fdiff, size) + 2));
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
function statesFor(g: Group, hand: Hand, fixed: Record<string, number>): number[][] {
  const all = COMBOS[g.notes.length]!.map((c) => (hand === "R" ? c : c.slice().reverse()));
  const ok = all.filter((s) => g.notes.every((n, i) => fixed[n.id] === undefined || fixed[n.id] === s[i]));
  return ok.length > 0 ? ok : all;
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

function buildSegments(groups: Group[], hand: Hand, fixed: Record<string, number>): Segment[] {
  const segs: Segment[] = [];
  for (let gi = 0; gi < groups.length;) {
    const w = windowSegment(groups, gi, hand, fixed);
    if (w) { segs.push(w); gi = w.end + 1; continue; }
    segs.push({ start: gi, end: gi, options: statesFor(groups[gi]!, hand, fixed).map((st) => [st]) });
    gi++;
  }
  return segs;
}

function transition(pg: Group, ps: number[], g: Group, s: number[], hand: Hand, size: HandSize): Cost {
  const pairs: Array<[number, number]> = [[0, 0]];
  const pl = pg.notes.length - 1, nl = g.notes.length - 1;
  if (pl > 0 || nl > 0) pairs.push([pl, nl]);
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
  const segs = buildSegments(groups, hand, fixed);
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
