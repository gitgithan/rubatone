// Device-local settings shared by every screen. Parsed at the edge: bad stored values fall back to defaults.
import { useCallback, useEffect, useState } from "react";
import type { HandSize } from "../../core/types";

export interface Settings { handSize: HandSize | null; pxPerMm: number | null }
const KEY = "rubatone.settings";
const DEFAULTS: Settings = { handSize: null, pxPerMm: null };

export function parseSettings(raw: string | null): Settings {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    const hs = v.handSize;
    const ppm = v.pxPerMm;
    return {
      handSize: hs === "small" || hs === "medium" || hs === "large" ? hs : null,
      pxPerMm: typeof ppm === "number" && Number.isFinite(ppm) && ppm > 0.5 && ppm < 50 ? ppm : null,
    };
  } catch {
    return DEFAULTS;
  }
}

// Storage can throw (private mode, quota, blocked): fall back to in-memory defaults.
function readStored(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
function writeStored(s: Settings): void {
  try { writeStored(s); } catch { /* keep the settings in memory only */ }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [s, setS] = useState<Settings>(() => parseSettings(readStored()));
  useEffect(() => { writeStored(s); }, [s]);
  const update = useCallback((patch: Partial<Settings>) => setS((prev) => ({ ...prev, ...patch })), []);
  return [s, update];
}
