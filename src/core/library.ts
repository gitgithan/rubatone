// Saved scores (R12.x): what a finished reading leaves in the user's browser. Pure parts only.

/** One saved reading: the raw MusicXML pages (re-parsed on open, so later parser fixes apply) and the learner's finger overrides. */
export interface SavedScore { key: string; name: string; savedAt: string; pages: string[]; fixed: Record<string, number> }

/** Identity of a reading: the PDF bytes plus the selected lines, so the same file and selection is never read twice. */
export async function readingKey(pdf: ArrayBuffer, selection: unknown): Promise<string> {
  const sel = new TextEncoder().encode(JSON.stringify(selection ?? "whole"));
  const all = new Uint8Array(pdf.byteLength + 1 + sel.byteLength);
  all.set(new Uint8Array(pdf), 0); all[pdf.byteLength] = 0; all.set(sel, pdf.byteLength + 1);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Validate an entry read back from storage. Anything malformed is dropped, never trusted. */
export function parseSaved(v: unknown): SavedScore | null {
  const e = v as Partial<SavedScore> | null;
  if (!e || typeof e !== "object") return null;
  if (typeof e.key !== "string" || !/^[0-9a-f]{64}$/.test(e.key)) return null;
  if (typeof e.name !== "string" || e.name.length === 0 || e.name.length > 200) return null;
  if (typeof e.savedAt !== "string" || Number.isNaN(Date.parse(e.savedAt))) return null;
  if (!Array.isArray(e.pages) || e.pages.length === 0 || e.pages.length > 24 || !e.pages.every((p) => typeof p === "string" && p.length < 5_000_000)) return null;
  const fixed: Record<string, number> = {};
  if (e.fixed && typeof e.fixed === "object") for (const [k, f] of Object.entries(e.fixed)) if (Number.isInteger(f) && (f as number) >= 1 && (f as number) <= 5) fixed[k] = f as number;
  return { key: e.key, name: e.name, savedAt: e.savedAt, pages: e.pages, fixed };
}
