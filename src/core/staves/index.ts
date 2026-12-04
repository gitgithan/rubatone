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

/**
 * Number of staves: groups of exactly five evenly spaced long horizontal lines, set apart from other lines.
 * `dpi` scales the allowed line spacing (about 20 px between staff lines at 300 dpi).
 * A neighbouring line at the same spacing (a beam, a ledger line) counts against a staff only if it is as dark as the staff lines,
 * so lined paper (many equally dark, evenly spaced lines) and text give 0.
 */
export function findStaves(dark: number[], dpi = 300, minFrac = 0.4): number {
  const lines: number[] = [], strength: number[] = [];
  for (let y = 0; y < dark.length;) {
    if (dark[y]! < minFrac) { y++; continue; }
    let end = y;
    while (end + 1 < dark.length && dark[end + 1]! >= minFrac) end++;
    if (end - y + 1 <= Math.max(2, (6 * dpi) / 300)) { lines.push((y + end) / 2); strength.push(Math.max(...dark.slice(y, end + 1))); } // thin runs only: a black box is not a staff line
    y = end + 1;
  }
  const minS = (8 * dpi) / 300, maxS = (45 * dpi) / 300;
  let staves = 0;
  for (let i = 0; i + 4 < lines.length;) {
    const g = [1, 2, 3, 4].map((k) => lines[i + k]! - lines[i + k - 1]!);
    const s = [...g].sort((a, b) => a - b)[1]! / 2 + [...g].sort((a, b) => a - b)[2]! / 2;
    const even = s >= minS && s <= maxS && g.every((x) => x >= 0.75 * s && x <= 1.25 * s);
    const weakest = Math.min(...strength.slice(i, i + 5));
    const apartBefore = i === 0 || lines[i]! - lines[i - 1]! > 1.6 * s || strength[i - 1]! < 0.8 * weakest;
    const apartAfter = i + 5 >= lines.length || lines[i + 5]! - lines[i + 4]! > 1.6 * s || strength[i + 5]! < 0.8 * weakest;
    if (even && apartBefore && apartAfter) { staves++; i += 5; } else i++;
  }
  return staves;
}
