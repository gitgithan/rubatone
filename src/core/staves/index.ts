// Is this printed sheet music? (R12 guard). Counts five-line staves from how dark each pixel row is.
// Mirrored in services/omr/pages.py (find_staves); keep the two in step.

/** Dark fraction per pixel row, 0..1, from RGBA pixels (a pixel is dark below luminance 160). */
export function rowDarkness(rgba: Uint8ClampedArray, width: number, height: number): number[] {
  const out = new Array<number>(height).fill(0);
  for (let y = 0; y < height; y++) {
    let dark = 0;
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) if (0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]! < 160) dark++;
    out[y] = dark / width;
  }
  return out;
}

/** Skew search: angles tried, in degrees either side of level, and how much better than level a tilt must score. */
const SKEW_MAX = 1, SKEW_STEP = 0.05, SKEW_GAIN = 1.05;

/**
 * Row darkness after levelling a lightly rotated scan (R12). A page rotated by 0.1-0.5 degrees drops 2-11 px across 1240 px,
 * which smears every 1-2 px staff line over several rows so none is dark enough. This tries tilts up to 1 degree and keeps the one
 * that makes the rows most sharply dark or light (sum of squares); a tilt must beat level by 5%, so straight pages are untouched.
 * Mirrored in pages.py (row_darkness_deskewed).
 */
export function rowDarknessDeskewed(rgba: Uint8ClampedArray, width: number, height: number): number[] {
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) if (0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]! < 160) { xs.push(x); ys.push(y); }
  }
  const off = Math.ceil(Math.tan((SKEW_MAX * Math.PI) / 180) * width) + 1, n = height + 2 * off;
  const profile = (slope: number) => {
    const c = new Array<number>(n).fill(0);
    for (let k = 0; k < xs.length; k++) c[Math.floor(ys[k]! - xs[k]! * slope + 0.5) + off]!++;
    return c;
  };
  const score = (c: number[]) => c.reduce((a, v) => a + v * v, 0);
  let best = profile(0), bestScore = score(best) * SKEW_GAIN;
  for (let a = 1; a <= Math.round(SKEW_MAX / SKEW_STEP); a++) {
    for (const sign of [1, -1]) {
      const c = profile(sign * Math.tan((a * SKEW_STEP * Math.PI) / 180)), sc = score(c);
      if (sc > bestScore) { best = c; bestScore = sc; }
    }
  }
  return best.map((v) => v / width);
}

/**
 * Number of staves: groups of exactly five evenly spaced long horizontal lines, set apart from other lines.
 * `dpi` scales the allowed line spacing (about 20 px between staff lines at 300 dpi).
 * A line normally spans at least `minFrac` of the page width. Fainter lines (down to 4/5 of that) count only as a whole staff of
 * five equally dark lines with nothing but light marks between them: the short last system of a piece, never noise.
 * A neighbouring line at the same spacing (a beam, a ledger line) counts against a staff only if it is as dark as the staff lines,
 * so lined paper (many equally dark, evenly spaced lines) and text give 0.
 * A beam that hangs from a line merges with it into one thick run; only the darkest rows of such a run are the line.
 */
export function findStaves(dark: number[], dpi = 300, minFrac = 0.4): number {
  const low = 0.8 * minFrac;
  const maxThick = Math.max(2, (6 * dpi) / 300);
  const cand: { y: number; v: number }[] = [];
  for (let y = 0; y < dark.length;) {
    if (dark[y]! < low) { y++; continue; }
    let end = y;
    while (end + 1 < dark.length && dark[end + 1]! >= low) end++;
    const peak = Math.max(...dark.slice(y, end + 1));
    if (end - y + 1 <= maxThick) cand.push({ y: (y + end) / 2, v: peak });
    else {
      // thick run: the line is its darkest rows if everything else in the run is clearly fainter (a beam); a black box has none
      const core = 0.8 * peak;
      let ok = true;
      const found: { y: number; v: number }[] = [];
      for (let a = y; a <= end;) {
        if (dark[a]! < core) { if (dark[a]! > 0.7 * peak) ok = false; a++; continue; }
        let b = a;
        while (b + 1 <= end && dark[b + 1]! >= core) b++;
        if (b - a + 1 <= maxThick) found.push({ y: (a + b) / 2, v: peak }); else ok = false;
        a = b + 1;
      }
      if (ok) cand.push(...found);
    }
    y = end + 1;
  }
  const minS = (8 * dpi) / 300, maxS = (45 * dpi) / 300;
  // a much fainter mark between strong lines (a beam inside the staff) is not a line; one with a strong line on one side only still counts against a staff
  const lines: number[] = [], strength: number[] = [];
  for (const c of cand) {
    const strong = (o: { y: number; v: number }) => o.v * 0.7 > c.v && Math.abs(o.y - c.y) <= 3 * maxS;
    if (cand.some((o) => strong(o) && o.y < c.y) && cand.some((o) => strong(o) && o.y > c.y)) continue;
    lines.push(c.y); strength.push(c.v);
  }
  let staves = 0;
  for (let i = 0; i + 4 < lines.length;) {
    const g = [1, 2, 3, 4].map((k) => lines[i + k]! - lines[i + k - 1]!);
    const sg = [...g].sort((a, b) => a - b);
    const s = sg[1]! / 2 + sg[2]! / 2;
    const even = s >= minS && s <= maxS && g.every((x) => x >= 0.75 * s && x <= 1.25 * s);
    const weakest = Math.min(...strength.slice(i, i + 5));
    const apartBefore = i === 0 || lines[i]! - lines[i - 1]! > 1.6 * s || strength[i - 1]! < 0.8 * weakest;
    const apartAfter = i + 5 >= lines.length || lines[i + 5]! - lines[i + 4]! > 1.6 * s || strength[i + 5]! < 0.8 * weakest;
    let faintOk = true;
    if (weakest < minFrac) { // a faint staff: equally dark lines, quiet between them
      const hw = maxThick / 2 + 1;
      faintOk = Math.max(...strength.slice(i, i + 5)) <= 1.15 * weakest;
      for (let k = i; faintOk && k < i + 4; k++) for (let y = Math.ceil(lines[k]! + hw); y <= lines[k + 1]! - hw; y++) if (dark[y]! > 0.6 * weakest) { faintOk = false; break; }
    }
    if (even && apartBefore && apartAfter && faintOk) { staves++; i += 5; } else i++;
  }
  return staves;
}
