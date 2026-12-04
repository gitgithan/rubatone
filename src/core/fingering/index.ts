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
  shift: 6,              // jump of more than 12 semitones
  shiftPerSemitone: 1,
} as const;

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number) => BLACK.has(((m % 12) + 12) % 12);

interface Group { notes: Note[] }
interface Cost { cost: number; flags: Array<[Note, FingeringFlag["reason"]]> }

function natural(df: number, size: HandSize): number { return (REACH[size] * df) / 4; }

function pairCost(a: Note, fa: number, b: Note, fb: number, hand: Hand, size: HandSize): Cost {
  const flags: Cost["flags"] = [];
  let cost = 0;
  const d = b.midi - a.midi;
  const ad = Math.abs(d);
  const df = fb - fa;
  const dir = hand === "R" ? 1 : -1;
  if (ad > 12) { cost += WEIGHTS.shift + WEIGHTS.shiftPerSemitone * (ad - 12); flags.push([b, "shift"]); }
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
  return starts.map((s) => {
    const g = byStart.get(s)!.slice().sort((a, b) => a.midi - b.midi || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { notes: hand === "R" ? g.slice(-5) : g.slice(0, 5) };
  });
}

/** Finger states for a group, in pitch order. RH: fingers rise with pitch. LH: they fall. */
function statesFor(g: Group, hand: Hand, fixed: Record<string, number>): number[][] {
  const all = COMBOS[g.notes.length]!.map((c) => (hand === "R" ? c : c.slice().reverse()));
  const ok = all.filter((s) => g.notes.every((n, i) => fixed[n.id] === undefined || fixed[n.id] === s[i]));
  return ok.length > 0 ? ok : all;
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
  const states = groups.map((g) => statesFor(g, hand, fixed));
  const own = groups.map((g, gi) => states[gi]!.map((s) => chordCost(g.notes, s, size).cost));
  let prev = own[0]!.slice();
  const back: number[][] = [[]];
  for (let gi = 1; gi < groups.length; gi++) {
    const cur: number[] = [];
    const bp: number[] = [];
    for (let si = 0; si < states[gi]!.length; si++) {
      let best = Infinity, bi = 0;
      for (let pi = 0; pi < states[gi - 1]!.length; pi++) {
        const t = prev[pi]! + transition(groups[gi - 1]!, states[gi - 1]![pi]!, groups[gi]!, states[gi]![si]!, hand, size).cost;
        if (t < best) { best = t; bi = pi; }
      }
      cur.push(best + own[gi]![si]!);
      bp.push(bi);
    }
    back.push(bp);
    prev = cur;
  }
  let bi = 0;
  for (let i = 1; i < prev.length; i++) if (prev[i]! < prev[bi]!) bi = i;
  const total = prev[bi]!;
  const picks: number[] = new Array(groups.length);
  for (let gi = groups.length - 1; gi >= 0; gi--) { picks[gi] = bi; bi = back[gi]![bi] ?? 0; }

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
    const s = states[gi]![picks[gi]!]!;
    g.notes.forEach((n, i) => { fingers[n.id] = s[i]!; });
    addFlags(chordCost(g.notes, s, size).flags);
    if (gi > 0) addFlags(transition(groups[gi - 1]!, states[gi - 1]![picks[gi - 1]!]!, g, s, hand, size).flags);
  });
  return { fingers, flags, cost: total };
}

export function fingerScore(notes: Note[], size: HandSize, fixed: Record<string, number> = {}): Record<Hand, FingeringResult> {
  return {
    L: assignFingering(notes.filter((n) => n.hand === "L"), "L", size, fixed),
    R: assignFingering(notes.filter((n) => n.hand === "R"), "R", size, fixed),
  };
}
