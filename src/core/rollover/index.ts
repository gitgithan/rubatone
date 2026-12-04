// Key rollover tracking (R5.6): which keys the browser sees held together. Pure and immutable.

export const MIN_RECORDED = 5;

export interface RolloverState {
  down: string[];        // event.code values held now, in press order
  max: number;           // most keys ever held together
  best: string[];        // the set that reached max
  sets: string[][];      // largest sets seen (>= MIN_RECORDED); none is a subset of another
  pinWins: string[][];   // pinned sets that were fully held at some moment (sorted codes)
}

export const initialRollover = (): RolloverState => ({ down: [], max: 0, best: [], sets: [], pinWins: [] });

const isSubset = (a: string[], b: string[]) => a.every((c) => b.includes(c));

/** True when every pinned key is held. An empty pin set is never complete. */
export function pinnedComplete(pins: string[], down: string[]): boolean {
  return pins.length > 0 && isSubset(pins, down);
}

export function press(s: RolloverState, code: string, pins: string[] = []): RolloverState {
  if (s.down.includes(code)) return s;
  const down = [...s.down, code];
  let sets = s.sets;
  if (down.length >= MIN_RECORDED && !sets.some((v) => isSubset(down, v))) {
    sets = [...sets.filter((v) => !isSubset(v, down)), [...down].sort()];
  }
  const max = Math.max(s.max, down.length);
  const best = down.length > s.max ? [...down] : s.best;
  let pinWins = s.pinWins;
  if (pinnedComplete(pins, down)) {
    const key = [...pins].sort();
    if (!pinWins.some((w) => w.join() === key.join())) pinWins = [...pinWins, key];
  }
  return { down, max, best, sets, pinWins };
}

export function release(s: RolloverState, code: string): RolloverState {
  return s.down.includes(code) ? { ...s, down: s.down.filter((c) => c !== code) } : s;
}

/** Window lost focus: the browser will not send keyup for held keys. */
export const releaseAll = (s: RolloverState): RolloverState => ({ ...s, down: [] });
