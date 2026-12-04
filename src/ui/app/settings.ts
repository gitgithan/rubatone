// Device-local settings shared by every screen. Parsed at the edge: bad stored values fall back to defaults.
import { useCallback, useEffect, useState } from "react";
import type { HandSize } from "../../core/types";
import { GAME_KEYS } from "../../core/keymap";
import type { KeyboardProfile } from "../../core/keyneeds";

export interface Settings { handSize: HandSize | null; pxPerMm: number | null; keyboard: KeyboardProfile | null }
const KEY = "rubatone.settings";
const DEFAULTS: Settings = { handSize: null, pxPerMm: null, keyboard: null };

export function parseSettings(raw: string | null): Settings {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    const hs = v.handSize;
    const ppm = v.pxPerMm;
    return {
      handSize: hs === "small" || hs === "medium" || hs === "large" ? hs : null,
      pxPerMm: typeof ppm === "number" && Number.isFinite(ppm) && ppm > 0.5 && ppm < 50 ? ppm : null,
      keyboard: parseKeyboard(v.keyboard),
    };
  } catch {
    return DEFAULTS;
  }
}

function parseKeyboard(v: unknown): KeyboardProfile | null {
  const k = v as { max?: unknown; sets?: unknown } | null;
  if (!k || typeof k !== "object" || typeof k.max !== "number" || !Number.isInteger(k.max) || k.max < 0 || k.max > GAME_KEYS.length || !Array.isArray(k.sets)) return null;
  const sets = k.sets.filter((s): s is string[] => Array.isArray(s) && s.length >= 2 && s.length <= GAME_KEYS.length && s.every((c) => typeof c === "string" && GAME_KEYS.includes(c)));
  return { max: k.max, sets: sets.slice(0, 200) };
}

// Storage can throw (private mode, quota, blocked): fall back to in-memory defaults.
type Store = Pick<Storage, "getItem" | "setItem">;
const browserStore = (): Store | null => { try { return localStorage; } catch { return null; } };
export function readStored(store: Store | null = browserStore()): string | null {
  try { return store?.getItem(KEY) ?? null; } catch { return null; }
}
export function writeStored(s: Settings, store: Store | null = browserStore()): void {
  try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* keep the settings in memory only */ }
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [s, setS] = useState<Settings>(() => parseSettings(readStored()));
  useEffect(() => { writeStored(s); }, [s]);
  const update = useCallback((patch: Partial<Settings>) => setS((prev) => ({ ...prev, ...patch })), []);
  return [s, update];
}
