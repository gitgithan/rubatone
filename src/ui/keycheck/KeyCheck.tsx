import { useEffect, useReducer, useState } from "react";
import { GAME_KEYS, KEYMAP } from "../../core/keymap";
import { initialRollover, pinnedComplete, press, release, releaseAll, type RolloverState } from "../../core/rollover";
import { addSeen } from "../../core/keyneeds";
import type { Settings } from "../app/settings";
import { PlayableTable } from "./PlayableTable";

/** Keys to pin from the URL, e.g. #/keys?pin=KeyA,KeyD,KeyJ (sent by the practice screen). */
const pinsFromUrl = (): string[] | null => {
  const q = new URLSearchParams(location.hash.split("?")[1] ?? "").get("pin");
  const codes = q?.split(",").filter((c) => GAME_KEYS.includes(c)) ?? [];
  return codes.length >= 2 ? codes : null;
};

// Rows of [event.code, label, width in key units]. A null code is a gap.
type K = [string | null, string?, number?];
const ROWS: K[][] = [
  [["Escape", "Esc"], [null, "", 0.5], ["F1"], ["F2"], ["F3"], ["F4"], [null, "", 0.3], ["F5"], ["F6"], ["F7"], ["F8"], [null, "", 0.3], ["F9"], ["F10"], ["F11"], ["F12"]],
  [["Backquote", "`"], ["Digit1", "1"], ["Digit2", "2"], ["Digit3", "3"], ["Digit4", "4"], ["Digit5", "5"], ["Digit6", "6"], ["Digit7", "7"], ["Digit8", "8"], ["Digit9", "9"], ["Digit0", "0"], ["Minus", "-"], ["Equal", "="], ["Backspace", "Bksp", 2]],
  [["Tab", "Tab", 1.5], ["KeyQ", "Q"], ["KeyW", "W"], ["KeyE", "E"], ["KeyR", "R"], ["KeyT", "T"], ["KeyY", "Y"], ["KeyU", "U"], ["KeyI", "I"], ["KeyO", "O"], ["KeyP", "P"], ["BracketLeft", "["], ["BracketRight", "]"], ["Backslash", "\\", 1.5]],
  [["CapsLock", "Caps", 1.8], ["KeyA", "A"], ["KeyS", "S"], ["KeyD", "D"], ["KeyF", "F"], ["KeyG", "G"], ["KeyH", "H"], ["KeyJ", "J"], ["KeyK", "K"], ["KeyL", "L"], ["Semicolon", ";"], ["Quote", "'"], ["Enter", "Enter", 2.2]],
  [["ShiftLeft", "Shift", 2.3], ["KeyZ", "Z"], ["KeyX", "X"], ["KeyC", "C"], ["KeyV", "V"], ["KeyB", "B"], ["KeyN", "N"], ["KeyM", "M"], ["Comma", ","], ["Period", "."], ["Slash", "/"], ["ShiftRight", "Shift", 2.7]],
  [["ControlLeft", "Ctrl", 1.4], ["MetaLeft", "Win", 1.2], ["AltLeft", "Alt", 1.3], ["Space", "Space", 6], ["AltRight", "Alt", 1.3], ["ContextMenu", "Menu", 1.2], ["ControlRight", "Ctrl", 1.4], [null, "", 0.3], ["ArrowLeft", "←"], ["ArrowUp", "↑"], ["ArrowDown", "↓"], ["ArrowRight", "→"]],
];
const NAMES = new Map<string, string>(ROWS.flat().filter((k) => k[0]).map(([c, l]) => [c!, l ?? c!]));
const label = (codes: string[]) => codes.map((c) => NAMES.get(c) ?? c).join(" + ");
const fingerOf = (c: string) => KEYMAP[c] ? (KEYMAP[c]!.hand === "both" ? "thumbs" : `${KEYMAP[c]!.hand}${KEYMAP[c]!.finger}`) : null;

type Act = { t: "down" | "up"; code: string; pins: string[] } | { t: "blur" } | { t: "reset" };
function reducer(s: RolloverState, a: Act): RolloverState {
  if (a.t === "down") return press(s, a.code, a.pins);
  if (a.t === "up") return release(s, a.code);
  if (a.t === "blur") return releaseAll(s);
  return initialRollover();
}

export function KeyCheck({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [pins, setPins] = useState<string[]>(() => pinsFromUrl() ?? GAME_KEYS);
  const [s, dispatch] = useReducer(reducer, undefined, initialRollover);
  // Remember what this keyboard registered (R5.7), so the practice screen can warn before a passage it may not register.
  useEffect(() => {
    const prev = settings.keyboard ?? { max: 0, sets: [] };
    const gameDown = s.down.filter((c) => GAME_KEYS.includes(c));
    if (gameDown.length < 2) return;
    const sets = addSeen(prev.sets, gameDown), max = Math.max(prev.max, gameDown.length);
    if (sets !== prev.sets || max !== prev.max) update({ keyboard: { max, sets } });
  }, [s.down]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { e.preventDefault(); if (!e.repeat) dispatch({ t: "down", code: e.code, pins }); };
    const up = (e: KeyboardEvent) => { e.preventDefault(); dispatch({ t: "up", code: e.code, pins }); };
    const blur = () => dispatch({ t: "blur" });
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", blur);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", blur); };
  }, [pins]);

  const togglePin = (c: string) => setPins((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length < 10 ? [...p, c] : p));
  const allPinned = pinnedComplete(pins, s.down);
  const pinnedDown = pins.filter((c) => s.down.includes(c)).length;
  const gameOk = s.pinWins.some((w) => GAME_KEYS.every((c) => w.includes(c)));
  const isGamePins = pins.length === GAME_KEYS.length && GAME_KEYS.every((c) => pins.includes(c));

  return (
    <section className="panel">
      <h1>Check your keyboard</h1>
      <p>Rubatone plays with nine keys: <b>A S D F</b> for left fingers 5 4 3 2, <b>J K L ;</b> for right fingers 2 3 4 5, and <b>Space</b> for both thumbs. Rest your fingers on them and <b>hold all nine down together</b>. Highlighted keys are the ones the browser sees held.</p>
      <div className={`status ${allPinned ? "good" : ""}`}>
        {allPinned ? "All pinned keys registered together ✓" : `Pinned keys held: ${pinnedDown} / ${pins.length}`}
        {isGamePins && gameOk && !allPinned && <span> · your keyboard passed the nine-key test</span>}
      </div>
      <div className="kb" onMouseDown={(e) => e.preventDefault()}>
        {ROWS.map((row, i) => (
          <div className="kb-row" key={i}>
            {row.map(([code, lab = code ?? "", w = 1], j) => code === null
              ? <div key={j} className="key gap" style={{ width: `${w * 3.1}rem` }} />
              : (
                <div key={code} title="Click to pin or unpin"
                  className={`key ${s.down.includes(code) ? "down" : ""} ${pins.includes(code) ? "pin" : ""} ${s.best.includes(code) ? "seen" : ""}`}
                  style={{ width: `${w * 3.1 - 0.25}rem` }} onClick={() => togglePin(code)}>
                  <span>{lab}</span>{fingerOf(code) && <small>{fingerOf(code)}</small>}
                </div>
              ))}
          </div>
        ))}
      </div>
      <div className="stats">
        <span>Held now: <b>{s.down.length}</b></span>
        <span>Most at once: <b>{s.max}</b></span>
        <span className="mono">{label(s.down) || "–"}</span>
      </div>
      <div className="row">
        <button onClick={() => setPins(GAME_KEYS)}>Pin the nine game keys</button>
        <button onClick={() => setPins([])}>Clear pins</button>
        <button onClick={() => dispatch({ t: "reset" })}>Reset results</button>
      </div>
      <div className="cols">
        <div>
          <h3>Largest sets held together</h3>
          <ol className="mono">{[...s.sets].sort((a, b) => b.length - a.length).slice(0, 8).map((v) => <li key={v.join()}>{v.length} keys: {label(v)}</li>)}</ol>
          {s.sets.length === 0 && <p className="muted">Hold five or more keys to record a set.</p>}
        </div>
        <div>
          <h3>Pinned sets that registered</h3>
          <ol className="mono">{s.pinWins.map((v) => <li key={v.join()}>{v.length} keys: {label(v)}</li>)}</ol>
          {s.pinWins.length === 0 && <p className="muted">Click keys to pin a set (outlined), then hold it.</p>}
        </div>
      </div>
      <div className="kbsaved">
        {settings.keyboard
          ? <>Saved for this browser: up to <b>{settings.keyboard.max}</b> game keys registered at once, {settings.keyboard.sets.length} combination{settings.keyboard.sets.length === 1 ? "" : "s"} recorded. <button onClick={() => update({ keyboard: null })}>Forget</button></>
          : <>Nothing saved yet. Hold the game keys in different combinations; what registers is saved for the practice screen.</>}
      </div>
      <PlayableTable settings={settings} />
      <details className="note">
        <summary>Why some keys drop out, and the limits of a shared thumb key</summary>
        <p>Laptop and budget keyboards wire keys in a grid. Some combinations, often across rows, cannot be told apart, so the keyboard drops a key (ghosting). Many USB and Bluetooth keyboards also report at most six ordinary keys at once. Browsers cannot read the wiring, so this check is the only way to know. The home row and Space work together on most keyboards because fast typists use them together.</p>
        <p>Both thumbs share Space. In practice, a thumb note counts as played on time if Space is already held when it is due. The game cannot tell your left thumb from your right, or check that a thumb was struck again while the other thumb holds Space.</p>
      </details>
    </section>
  );
}
