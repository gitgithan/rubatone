import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_WINDOWS, gradeOf, judgeRun, targetsFromNotes, type KeyEvent } from "../../core/judge";
import { KEYMAP } from "../../core/keymap";
import { buildReport, type RunReport } from "../../core/report";
import { PPQ, type FingeringFlag, type Note, type Score } from "../../core/types";
import { audio, playNote } from "../../io/audio";
import { SheetMusic } from "../sheet/SheetMusic";

const LANES = ["KeyA", "KeyS", "KeyD", "KeyF", "Space", "KeyJ", "KeyK", "KeyL", "Semicolon"];
const LEAD_IN = 3000, LANE_W = 78, H = 470, HIT_Y = 400, PX_PER_MS = 0.16;
const COLORS = { L: "#4cc9f0", R: "#ff7f5c" } as const;
const SANS = "'Space Grotesk Variable', system-ui, sans-serif", MONO = "'JetBrains Mono', ui-monospace, monospace";

export function Game({ score, sheetXml, accompaniment, fingers, flags, speed, fromTick, onDone, onQuit }: {
  score: Score; sheetXml: string; accompaniment: Note[]; fingers: Record<string, number>; flags: FingeringFlag[]; speed: number; fromTick: number;
  onDone: (r: RunReport) => void; onQuit: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  const [sheetTick, setSheetTick] = useState<number | null>(null);
  const shift = (n: Note) => ({ ...n, start: n.start - fromTick });
  const targets = useMemo(() => targetsFromNotes(score.notes.map(shift), fingers, score.tempoBpm || 90, speed, LEAD_IN), [score, fingers, speed]);
  const noteBar = useMemo(() => Object.fromEntries(score.notes.map((n) => [n.id, n.bar])), [score]);
  const lastEnd = Math.max(LEAD_IN, ...targets.map((t) => t.endMs));

  useEffect(() => {
    if (!running) return;
    const c = audio();
    const t0 = performance.now(), a0 = c.currentTime;
    const secPerTick = 60 / ((score.tempoBpm || 90) * speed * PPQ);
    const accStops = accompaniment.map((n) => playNote(n.midi, a0 + LEAD_IN / 1000 + (n.start - fromTick) * secPerTick, n.duration * secPerTick, 0.22));
    const events: KeyEvent[] = [];
    const open = new Map<string, { idx: number; stops: (() => void)[] }>();
    const flash = new Map<string, { text: string; at: number }>();
    const now = () => performance.now() - t0;

    const down = (e: KeyboardEvent) => {
      if (e.code === "Escape") { onQuit(); return; }
      if (!KEYMAP[e.code]) return;
      e.preventDefault();
      if (e.repeat || open.has(e.code)) return;
      const t = e.timeStamp - t0;
      events.push({ key: e.code, downMs: t, upMs: null });
      const near = targets.filter((x) => x.key === e.code && Math.abs(x.startMs - t) <= DEFAULT_WINDOWS.match);
      const pick = e.code === "Space" ? near.filter((x) => Math.abs(x.startMs - t) <= Math.min(...near.map((y) => Math.abs(y.startMs - t))) + 30) : near.sort((a, b) => Math.abs(a.startMs - t) - Math.abs(b.startMs - t)).slice(0, 1);
      const stops = pick.map((x) => playNote(x.midi, c.currentTime, (x.endMs - x.startMs) / 1000 + 0.05, 0.6));
      flash.set(e.code, { text: pick[0] ? gradeOf(t - pick[0].startMs) : "extra", at: t });
      open.set(e.code, { idx: events.length - 1, stops });
    };
    const up = (e: KeyboardEvent) => {
      const o = open.get(e.code);
      if (!o) return;
      e.preventDefault();
      events[o.idx]!.upMs = e.timeStamp - t0;
      o.stops.forEach((s) => s());
      open.delete(e.code);
    };
    // The window lost focus: its keyup events are lost, so release every held key now.
    const blur = () => {
      for (const [, o] of open) { events[o.idx]!.upMs = now(); o.stops.forEach((s) => s()); }
      open.clear();
    };
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", blur);

    let raf = 0, lastSheet = -1e9;
    const msPerTick = secPerTick * 1000;
    const draw = () => {
      const t = now(), cv = canvas.current, g = cv?.getContext("2d");
      if (cv && g) {
        g.clearRect(0, 0, cv.width, cv.height);
        LANES.forEach((code, i) => {
          const x = i * LANE_W;
          g.fillStyle = open.has(code) ? "#26331a" : i % 2 ? "#10141a" : "#0c0f14";
          g.fillRect(x, 0, LANE_W, H);
        });
        g.fillStyle = "#b8f53c"; g.shadowColor = "#b8f53c"; g.shadowBlur = 12; g.fillRect(0, HIT_Y, LANES.length * LANE_W, 3); g.shadowBlur = 0;
        for (const tg of targets) {
          if (tg.startMs - t > HIT_Y / PX_PER_MS || tg.endMs < t - 600) continue;
          const lane = LANES.indexOf(tg.key), yStart = HIT_Y - (tg.startMs - t) * PX_PER_MS, yEnd = HIT_Y - (tg.endMs - t) * PX_PER_MS;
          g.fillStyle = COLORS[tg.hand]; g.globalAlpha = 0.9;
          const h = Math.max(10, yStart - yEnd);
          g.beginPath(); g.roundRect(lane * LANE_W + 8 + (tg.key === "Space" ? (tg.hand === "L" ? -4 : 4) : 0), yStart - h, LANE_W - 16, h, 6); g.fill();
          g.globalAlpha = 1; g.fillStyle = "#0b0d11"; g.font = `700 13px ${MONO}`; g.textAlign = "center";
          g.fillText(String(tg.finger), lane * LANE_W + LANE_W / 2, yStart - 5);
        }
        LANES.forEach((code, i) => {
          const k = KEYMAP[code]!, x = i * LANE_W + LANE_W / 2;
          g.fillStyle = "#ece8df"; g.font = `700 16px ${MONO}`; g.textAlign = "center";
          g.fillText(k.label, x, HIT_Y + 30);
          g.fillStyle = "#8b95a5"; g.font = `12px ${SANS}`;
          g.fillText(k.hand === "both" ? "thumbs" : `${k.hand === "L" ? "left" : "right"} ${k.finger}`, x, HIT_Y + 48);
          const f = flash.get(code);
          if (f && t - f.at < 450) {
            g.globalAlpha = 1 - (t - f.at) / 450;
            g.fillStyle = f.text === "perfect" ? "#b8f53c" : f.text === "good" ? "#4cc9f0" : "#f6b93b";
            g.font = `700 14px ${SANS}`; g.fillText(f.text, x, HIT_Y - 14 - (t - f.at) / 20);
            g.globalAlpha = 1;
          }
        });
        if (t < LEAD_IN) { g.fillStyle = "rgba(236,232,223,.85)"; g.font = `700 48px ${MONO}`; g.textAlign = "center"; g.fillText(String(Math.ceil((LEAD_IN - t) / 1000)), (LANES.length * LANE_W) / 2, 180); }
      }
      if (t - lastSheet > 120) { lastSheet = t; setSheetTick(t < LEAD_IN ? null : fromTick + (t - LEAD_IN) / msPerTick); }
      if (t > lastEnd + 1200) {
        for (const [, o] of open) events[o.idx]!.upMs ??= null;
        onDone(buildReport(judgeRun(targets, events), flags, noteBar));
        return;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", blur); accStops.forEach((s) => s()); open.forEach((o) => o.stops.forEach((s) => s())); };
  }, [running]);

  return (
    <section className="panel game">
      <h1>Play: {score.title}</h1>
      <p>Press each key as its note reaches the line and <b>hold it</b> for the length of the bar. Thumbs share Space. {accompaniment.length > 0 && "The other hand plays along softly."} Esc to stop.</p>
      <SheetMusic xml={sheetXml} tick={sheetTick} fromTick={fromTick} compact />
      <div className="game-stage">
        <canvas ref={canvas} width={LANES.length * LANE_W} height={H} />
        {!running && (
          <div className="overlay">
            <p>{targets.length} notes · {Math.round(speed * 100)}% tempo · about {Math.round(lastEnd / 1000)} s</p>
            <button className="primary big" onClick={() => setRunning(true)} disabled={targets.length === 0}>Start</button>
            <button onClick={onQuit}>Back</button>
          </div>
        )}
      </div>
    </section>
  );
}
