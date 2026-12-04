// Selection of lines of music on PDF pages (R12). Pure: positions are fractions of the page height.

/** A horizontal band across the full width of one page: top and bottom as fractions (0 = top, 1 = bottom). */
export interface Band { page: number; top: number; bottom: number }

/** Render resolution for the reader. Must match what homr expects of a scanned page. */
export const READ_DPI = 300;
/** Smallest band in pixels at READ_DPI; mirrors MIN_IMAGE_HEIGHT in services/omr/pages.py. */
export const MIN_BAND_PX = 120;
export const MAX_BANDS = 12;

/** Smallest band as a fraction of a page `heightPt` points tall (72 pt per inch). */
export function minBandFraction(heightPt: number): number {
  return Math.min(1, MIN_BAND_PX / ((heightPt / 72) * READ_DPI));
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** A band from a drag between two y fractions, in any direction, grown symmetrically to the minimum and kept on the page. */
export function bandFromDrag(page: number, y0: number, y1: number, minFrac: number): Band {
  let top = clamp(Math.min(y0, y1)), bottom = clamp(Math.max(y0, y1));
  if (bottom - top < minFrac) {
    const mid = (top + bottom) / 2;
    top = clamp(mid - minFrac / 2); bottom = clamp(top + minFrac); top = clamp(bottom - minFrac);
  }
  return { page, top, bottom };
}

/** Reading order (page, then top to bottom), with overlapping or touching bands on a page merged into one. */
export function normalizeBands(bands: Band[]): Band[] {
  const sorted = [...bands].sort((a, b) => a.page - b.page || a.top - b.top);
  const out: Band[] = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && last.page === b.page && b.top <= last.bottom) last.bottom = Math.max(last.bottom, b.bottom);
    else out.push({ ...b });
  }
  return out;
}
