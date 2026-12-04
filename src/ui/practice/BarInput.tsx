import { useEffect, useState } from "react";

/** A number box you can type in freely: the value is checked when it is valid or when you leave the box, not on every key.
 *  (Clamping on every keystroke made it impossible to clear the box or to type a number whose first digit is out of range.) */
export function BarInput({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    const v = text.trim() === "" || !Number.isFinite(n) ? value : Math.max(min, Math.min(Math.round(n), max));
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <input type="number" min={min} max={max} step={1} aria-label={label} value={text}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9]/g, "");
        setText(t);
        const n = Number(t);
        if (t !== "" && n >= min && n <= max && n !== value) onChange(n); // a valid number applies at once
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") { (e.target as HTMLInputElement).blur(); return; }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") { // hold the key to run to the end (or the start) of the piece
          e.preventDefault();
          const n = Number(text), cur = text.trim() !== "" && Number.isFinite(n) ? n : value;
          const v = Math.max(min, Math.min(cur + (e.key === "ArrowUp" ? 1 : -1), max));
          setText(String(v));
          if (v !== value) onChange(v);
        }
      }}
      title={`${min} to ${max}. Up and down arrows change it; hold to run to the end.`}
      onFocus={(e) => e.target.select()} />
  );
}
