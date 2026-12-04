import { useEffect, useMemo, useRef } from "react";
import { PPQ, type FingeringFlag, type Score } from "../../core/types";

const SHARPS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const FLATS = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
/** Note name spelled for the key: flats in flat keys (keyFifths < 0), sharps otherwise. */
export const noteName = (m: number, keyFifths = 0) => `${(keyFifths < 0 ? FLATS : SHARPS)[m % 12]}${Math.floor(m / 12) - 1}`;
const REASON: Record<FingeringFlag["reason"], string> = { stretch: "stretch beyond your reach", shift: "hand shift over an octave", crossing: "finger crossing", "thumb-on-black": "thumb on a black key" };
export const reasonText = (r: FingeringFlag["reason"]) => REASON[r];

const X_PER_Q = 56, ROW = 8;

export function PianoRoll({ score, fingers, flags, playTick, selected, onSelect, fromTick = 0, added, onSeek }: {
  added?: Set<string>; onSeek?: (tick: number) => void; score: Score; fingers: Record<string, number>; flags: FingeringFlag[]; playTick: number | null;
  selected: string | null; onSelect: (id: string) => void; fromTick?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const flagged = useMemo(() => new Map(flags.map((f) => [f.noteId, f.reason])), [flags]);
  const lo = Math.min(...score.notes.map((n) => n.midi), 60) - 2, hi = Math.max(...score.notes.map((n) => n.midi), 72) + 2;
  const endTick = Math.max(...score.bars.map((b) => b.start + b.expected), ...score.notes.map((n) => n.start + n.duration), 1);
  const x = (t: number) => ((t - fromTick) / PPQ) * X_PER_Q + 36;
  const y = (m: number) => (hi - m) * ROW + 18;
  const W = x(endTick) + 20, H = (hi - lo) * ROW + 30;

  const selNote = selected ? score.notes.find((n) => n.id === selected) : undefined;
  const selBar = selNote ? score.bars.find((b) => b.number === selNote.bar) : undefined;
  useEffect(() => {
    if (!selNote || !wrap.current) return;
    const px = x(selNote.start), el = wrap.current;
    if (px < el.scrollLeft + 40 || px > el.scrollLeft + el.clientWidth - 80) el.scrollTo({ left: Math.max(0, px - 160), behavior: "smooth" });
  }, [selected]);

  useEffect(() => {
    if (playTick === null || !wrap.current) return;
    const px = x(playTick), el = wrap.current;
    if (px < el.scrollLeft + 80 || px > el.scrollLeft + el.clientWidth - 160) el.scrollLeft = px - 120;
  }, [playTick]);

  return (
    <div className="roll-wrap" ref={wrap}>
      <svg width={W} height={H} className={`roll ${onSeek ? "seekable" : ""}`}
        onClick={(e) => {
          // Click on empty space: play from there (a click on a note selects it instead).
          if (!onSeek || (e.target as Element).closest(".note-g")) return;
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          onSeek(Math.max(fromTick, Math.min(endTick, fromTick + ((px - 36) / X_PER_Q) * PPQ)));
        }}>
        {Array.from({ length: hi - lo }, (_, i) => hi - i).filter((m) => m % 12 === 0).map((m) => (
          <g key={m}><line x1={0} x2={W} y1={y(m) + ROW} y2={y(m) + ROW} className="cline" /><text x={2} y={y(m) + ROW - 1} className="clabel">{noteName(m)}</text></g>
        ))}
        {selBar && <rect x={x(selBar.start)} y={0} width={(selBar.expected / PPQ) * X_PER_Q} height={H} className="bar-mark" />}
        {score.bars.filter((b) => b.start + b.expected > fromTick).map((b) => (
          <g key={b.number}>
            {b.status === "needs-review" && <rect x={x(b.start)} y={0} width={(b.expected / PPQ) * X_PER_Q} height={H} className="review" />}
            <line x1={x(b.start)} x2={x(b.start)} y1={12} y2={H} className="barline" />
            <text x={x(b.start) + 3} y={10} className="barnum">{b.number}{b.status === "needs-review" ? " ⚠" : ""}</text>
          </g>
        ))}
        {score.notes.map((n) => {
          const on = playTick !== null && n.start <= playTick && playTick < n.start + n.duration;
          const f = fingers[n.id], reason = flagged.get(n.id);
          return (
            <g key={n.id} onClick={() => onSelect(n.id)} className="note-g">
              <title>{`${noteName(n.midi)} · bar ${n.bar} · ${n.hand === "L" ? "left" : "right"} hand${f ? ` · finger ${f}` : ""}${reason ? ` · ${REASON[reason]}` : ""}`}</title>
              <rect x={x(n.start)} y={y(n.midi)} width={Math.max(4, (n.duration / PPQ) * X_PER_Q - 1.5)} height={ROW + 3} rx={3}
                className={`note ${n.hand} ${on ? "on" : ""} ${reason ? "flag" : ""} ${added?.has(n.id) ? "added" : ""} ${selected === n.id ? "sel" : ""}`} />
              {reason && <g className="flagmark"><circle cx={x(n.start) + 4} cy={y(n.midi) - 3} r={6} /><text x={x(n.start) + 4} y={y(n.midi) + 0.5}>!</text></g>}
              {f && <text x={x(n.start) + 3} y={y(n.midi) + ROW + 1} className="fnum">{f}</text>}
            </g>
          );
        })}
        {playTick !== null && <line x1={x(playTick)} x2={x(playTick)} y1={0} y2={H} className="playhead" />}
      </svg>
    </div>
  );
}
