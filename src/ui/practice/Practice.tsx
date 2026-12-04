import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { barReport, repairBars } from "../../core/bars";
import { layerDiff, makeLayer, type HandChoice } from "../../core/layers";
import { fingerPiece, forNotes } from "../../core/transfer";
import { concatScores, parseMusicXML } from "../../core/score";
import { PPQ, type LayerLevel, type Note, type Score } from "../../core/types";
import { audio, loadPiano, playNote } from "../../io/audio";
import { EXAMPLES } from "../../io/examples";
import { pollJob, submitImages, submitPdf } from "../../io/omr";
import { PdfPicker } from "../upload/PdfPicker";
import { exportXML, toNotationXML } from "../../core/notation";
import { deleteSaved, getSaved, listSaved, putSaved } from "../../io/library";
import { readingKey, type SavedScore } from "../../core/library";
import { KeyboardFitView } from "./KeyboardFit";
import { assessKeyboard, keyCombos } from "../../core/keyneeds";
import type { Settings } from "../app/settings";
import type { HandSize } from "../../core/types";
import { Game } from "../game/Game";
import { ReportView } from "../report/Report";
import type { RunReport } from "../../core/report";
import { PianoRoll, noteName, reasonText } from "./PianoRoll";
import { SheetMusic } from "../sheet/SheetMusic";

const LAYERS: { level: LayerLevel; label: string }[] = [
  { level: 1, label: "1 · Tune + held bass (about Grade 1)" }, { level: 2, label: "2 · Tune + bass line (about Grade 2)" }, { level: 3, label: "3 · Up to 3 notes per hand (Grade 3 and up)" }, { level: 4, label: "4 · Full score" },
];

const SIZES: { size: HandSize; label: string }[] = [{ size: "small", label: "Small" }, { size: "medium", label: "Medium" }, { size: "large", label: "Large" }];

export function Practice({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [pieceId, setPieceId] = useState(EXAMPLES[0]!.id);
  const [score, setScore] = useState<Score | null>(null);
  const [loadMsg, setLoadMsg] = useState<string | null>(null);
  const [level, setLevel] = useState<LayerLevel>(1);
  const [hands, setHands] = useState<HandChoice>("both");
  const [speed, setSpeed] = useState(0.7);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(8);
  const [fixed, setFixed] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [playTick, setPlayTick] = useState<number | null>(null);
  const [mode, setMode] = useState<"preview" | "game" | "report">("preview");
  // One comparison at a time, in one accent colour: what this layer adds, or fingers that change with hand size.
  const [mark, setMark] = useState<"added" | "size" | "none">("added");
  const compare = mark === "size", showAdded = mark === "added";
  const [report, setReport] = useState<RunReport | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const size = settings.handSize ?? "medium";

  useEffect(() => { void loadPiano(); }, []);

  // Load an example piece.
  useEffect(() => {
    const ex = EXAMPLES.find((e) => e.id === pieceId);
    if (!ex) return;
    let live = true;
    setLoadMsg("Loading…");
    fetch(ex.file).then((r) => r.text()).then((xml) => {
      if (!live) return;
      const s = repairBars(parseMusicXML(xml, ex.title));
      setScore(s); setFixed({}); setFrom(1); setTo(Math.min(8, s.bars.length)); setLoadMsg(null);
    }).catch((e: unknown) => live && setLoadMsg(`Could not load the piece: ${String(e)}`));
    return () => { live = false; };
  }, [pieceId]);

  const full = useMemo(() => (score ? makeLayer(score, level, "both") : null), [score, level]);
  const ranged = useMemo(() => {
    if (!full) return null;
    const notes = full.notes.filter((n) => n.bar >= from && n.bar <= to);
    return { ...full, notes, bars: full.bars.filter((b) => b.number >= from && b.number <= to) };
  }, [full, from, to]);
  const chosen = useMemo(() => (ranged ? { ...ranged, notes: ranged.notes.filter((n) => hands === "both" || n.hand === hands) } : null), [ranged, hands]);
  // Finger the whole piece once (full layer, all bars) so a note keeps its finger in every layer and bar range.
  const piece = useMemo(() => (score ? fingerPiece(score, size, fixed) : null), [score, size, fixed]);
  const fing = useMemo(() => (piece && chosen ? forNotes(piece, chosen.notes, size) : null), [piece, chosen, size]);
  const fingers = fing?.fingers ?? {};
  const flags = fing?.flags ?? [];
  // Compare: which shown notes get a different finger for a small hand than for a large one.
  const sizeDiff = useMemo(() => {
    if (!compare || !score || !chosen) return [];
    const sm = forNotes(fingerPiece(score, "small", fixed), chosen.notes, "small");
    const lg = forNotes(fingerPiece(score, "large", fixed), chosen.notes, "large");
    return chosen.notes.filter((n) => sm.fingers[n.id] !== lg.fingers[n.id]).map((n) => ({ n, small: sm.fingers[n.id]!, large: lg.fingers[n.id]! }));
  }, [compare, score, chosen, fixed]);
  // What this layer adds over the one below, in the chosen bars and hands (R9.5).
  const diff = useMemo(() => (score && level > 1 ? layerDiff(score, level, hands, (n) => n.bar >= from && n.bar <= to) : null), [score, level, hands, from, to]);
  const added = useMemo(() => new Set(showAdded && diff ? diff.added.map((n) => n.id) : []), [showAdded, diff]);
  // What this passage needs from the computer keyboard, against what the keyboard check saw (R5.7).
  const kbFit = useMemo(() => (chosen ? assessKeyboard(keyCombos(chosen.notes, fingers), settings.keyboard) : null), [chosen, fingers, settings.keyboard]);
  const fromTick = ranged?.bars[0]?.start ?? 0;
  // Full score for the chosen bars, with the layer's notes (for the chosen hands) in ink and the rest masked in grey (R9.1).
  const sheetXml = useMemo(() => {
    if (!score || !chosen) return "";
    const inRange = { ...score, notes: score.notes.filter((n) => n.bar >= from && n.bar <= to), bars: score.bars.filter((b) => b.number >= from && b.number <= to) };
    return toNotationXML(inRange, { shown: new Set(chosen.notes.map((n) => n.id)), fingers, highlight: new Set(sizeDiff.map((d) => d.n.id)), added, selected });
  }, [score, chosen, fingers, from, to, sizeDiff, added, selected]);
  const bars = score ? barReport(score) : null;
  // Export (print or MusicXML) of exactly what is being practised: this layer, bars and hands, with the fingering.
  const exportDoc = () => {
    if (!score || !chosen) return null;
    const lvl = LAYERS.find((l) => l.level === level)!.label.replace(/^\d · /, "");
    const who = hands === "both" ? "both hands" : hands === "R" ? "right hand" : "left hand";
    const subtitle = `Layer ${level}: ${lvl} · bars ${from}-${to}, ${who} · fingering for a ${size} hand · Rubatone`;
    return { xml: exportXML(score, chosen.notes, fingers, score.title || "Untitled", subtitle), file: `${(score.title || "score").replace(/[^\w-]+/g, "_")}_layer${level}_bars${from}-${to}` };
  };
  const [printXml, setPrintXml] = useState<string | null>(null);
  useEffect(() => {
    const done = () => setPrintXml(null);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);
  const download = () => {
    const d = exportDoc(); if (!d) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([d.xml], { type: "application/vnd.recordare.musicxml+xml" }));
    a.download = `${d.file}.musicxml`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const sel = selected ? ranged?.notes.find((n) => n.id === selected) : undefined;

  const stop = () => { stopRef.current?.(); stopRef.current = null; setPlayTick(null); };
  useEffect(() => stop, []);

  // Playback reads the current layer and hands every frame (via this ref), so changing them while listening
  // takes effect at once: notes no longer in the layer are cancelled and newly added ones join from the playhead.
  const playSet = useRef<{ notes: Note[]; loud: Set<string> }>({ notes: [], loud: new Set() });
  playSet.current = { notes: ranged?.notes ?? [], loud: new Set(chosen?.notes.map((n) => n.id) ?? []) };

  // Tempo is read every frame too, so moving the slider while listening changes the speed at once.
  const spt = useRef(0.01);
  spt.current = 60 / (((ranged?.tempoBpm) || 90) * speed * PPQ);

  // Where Listen starts: set by clicking the roll or the sheet; while playing, a click jumps there at once.
  const [cue, setCue] = useState<number | null>(null);
  useEffect(() => setCue(null), [score, from, to]);
  const seek = (tick: number) => {
    setCue(tick);
    if (stopRef.current) listen(tick);
  };
  const seekBar = (rel: number, frac: number) => {
    const b = ranged?.bars.find((x) => x.number === from + rel - 1);
    if (!b || !chosen) return;
    const raw = b.start + frac * b.expected;
    // Snap to the nearest note start in that bar, so the click lands on a note, not between them.
    const starts = chosen.notes.filter((n) => n.bar === b.number).map((n) => n.start);
    seek(starts.length ? starts.reduce((best, s) => (Math.abs(s - raw) < Math.abs(best - raw) ? s : best)) : b.start);
  };

  const listen = (startAt?: number) => {
    if (!ranged) return;
    stop();
    const c = audio();
    const AHEAD = 0.25; // seconds scheduled ahead of the playhead
    const queued = new Map<string, { stop: () => void; at: number; endsAt: number }>();
    // The playhead is a musical clock: tick `t` at audio time `clock`, advancing at the current tempo.
    let clock = c.currentTime + 0.15, t = startAt ?? cue ?? fromTick, rate = spt.current, raf = 0;
    const tick = () => {
      const now = c.currentTime, secPerTick = spt.current;
      if (now > clock) { t += (now - clock) / rate; clock = now; }
      if (secPerTick !== rate) {
        // Tempo changed: notes queued but not yet sounding are rescheduled at the new speed.
        for (const [id, q] of queued) if (q.at > now) { q.stop(); queued.delete(id); }
        rate = secPerTick;
      }
      const horizon = t + Math.max(0, now + AHEAD - clock) / rate;
      const { notes, loud } = playSet.current;
      const ids = new Set(notes.map((n) => n.id));
      for (const [id, q] of queued) if (!ids.has(id) && q.endsAt > now) { q.stop(); queued.delete(id); }
      for (const n of notes) {
        if (queued.has(n.id) || n.start < t || n.start >= horizon) continue;
        const at = clock + (n.start - t) * rate, dur = n.duration * rate;
        queued.set(n.id, { stop: playNote(n.midi, at, dur, loud.has(n.id) ? 0.55 : 0.25), at, endsAt: at + dur });
      }
      const endTick = Math.max(fromTick, ...notes.map((n) => n.start + n.duration));
      if (t > endTick) { stop(); return; }
      setPlayTick(t); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    stopRef.current = () => { cancelAnimationFrame(raf); queued.forEach((q) => q.stop()); };
  };

  const [pdf, setPdf] = useState<File | null>(null);
  // Saved readings in this browser (no re-upload for the same PDF and lines), and the one open now.
  const [saved, setSaved] = useState<SavedScore[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  useEffect(() => { void listSaved().then(setSaved); }, []);
  const openScore = (e: SavedScore, msg: string | null) => {
    stop();
    const s = repairBars(concatScores(e.pages.map((x, i) => parseMusicXML(x, i === 0 ? e.name : undefined))));
    setPieceId("saved"); setOpenKey(e.key); setScore(s); setFixed(e.fixed); setFrom(1); setTo(Math.min(8, s.bars.length)); setSelected(null);
    setLoadMsg(msg);
  };
  // Keep the learner's finger overrides with the saved score.
  useEffect(() => {
    if (!openKey) return;
    const e = saved.find((x) => x.key === openKey);
    if (!e || JSON.stringify(e.fixed) === JSON.stringify(fixed)) return;
    const next = { ...e, fixed };
    void putSaved(next).then(() => setSaved((xs) => xs.map((x) => (x.key === next.key ? next : x))));
  }, [fixed, openKey]);
  /** Open a saved copy of this PDF and selection if there is one; otherwise read it and save the result. */
  const readOrOpen = async (file: File, selection: unknown, start: () => Promise<string>, what: string) => {
    const key = await readingKey(await file.arrayBuffer(), selection);
    const hit = await getSaved(key);
    if (hit) { setPdf(null); openScore(hit, `Opened your saved copy of ${hit.name}: no upload needed.`); return; }
    await runJob(start, file.name.replace(/\.pdf$/i, ""), what, key);
  };
  // Start a reading job and poll it until the score is ready (shared by selected lines and whole-PDF uploads).
  const runJob = async (start: () => Promise<string>, name: string, what: string, key: string) => {
    stop();
    setPdf(null);
    try {
      setLoadMsg(`Uploading ${what}…`);
      const t0 = Date.now(), job = await start();
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        const st = await pollJob(job);
        const secs = Math.round((Date.now() - t0) / 1000);
        if (st.status === "running") { setLoadMsg(st.pages ? `Reading ${st.pages} ${what} at the same time: ${st.done} of ${st.pages} done · ${secs} s` : `Starting the score reader… ${secs} s`); continue; }
        if (st.status === "error") { setLoadMsg(`${st.error.message} You can still use the example pieces.`); return; }
        const entry: SavedScore = { key, name, savedAt: new Date().toISOString(), pages: st.pages, fixed: {} };
        openScore(entry, `Read in ${secs} s. Saved in this browser under "Your scores".`);
        await putSaved(entry);
        setSaved((xs) => [entry, ...xs.filter((x) => x.key !== key)]);
        return;
      }
    } catch (e) {
      setLoadMsg(`${e instanceof Error ? e.message : String(e)} You can still use the example pieces.`);
    }
  };
  const onUpload = (file: File) => { stop(); setLoadMsg(null); setPdf(file); };

  if (mode === "game" && chosen && ranged) {
    return <Game score={chosen} sheetXml={sheetXml} accompaniment={hands === "both" ? [] : ranged.notes.filter((n) => n.hand !== hands)} fingers={fingers} flags={flags} speed={speed} fromTick={fromTick}
      onDone={(r) => { setReport(r); setMode("report"); }} onQuit={() => setMode("preview")} />;
  }
  if (mode === "report" && report) {
    return <ReportView report={report} keyboardNote={kbFit && (kbFit.overMax || kbFit.untested.length > 0) ? (kbFit.overMax ? `This passage needs ${kbFit.maxNeeded} keys at once, more than your keyboard registered in the keyboard check. Misses where many keys are held may be the keyboard, not you.` : `${kbFit.untested.length} key combination${kbFit.untested.length > 1 ? "s" : ""} in this passage ${kbFit.untested.length > 1 ? "were" : "was"} not confirmed in the keyboard check (bars ${[...new Set(kbFit.untested.flatMap((c) => c.bars))].sort((a, b) => a - b).slice(0, 6).join(", ")}). Misses there may be the keyboard, not you.`) : null} onRetry={() => setMode("game")} onBack={() => setMode("preview")} onSlower={() => { setSpeed((s) => Math.max(0.3, Math.round((s - 0.1) * 10) / 10)); setMode("preview"); }} />;
  }

  return (
    <section className="panel practice">
      <aside className="side">
        <div className="actions">
          {score && chosen ? (
            <>
              {playTick === null ? <button onClick={() => listen()}>▶ Listen{cue !== null && cue > fromTick ? ` from bar ${ranged?.bars.find((b) => cue >= b.start && cue < b.start + b.expected)?.number ?? ""}` : ""}</button> : <button onClick={stop}>■ Stop</button>}
              <button className="primary" onClick={() => { stop(); setMode("game"); }}>Play on the keyboard →</button>
            </>
          ) : <span className="muted">Pick a piece</span>}
        </div>
        <h3>Piece</h3>
        <div className="piecelist">
          {EXAMPLES.map((e) => (
            <button key={e.id} className={`pieceitem ${pieceId === e.id ? "on" : ""}`} onClick={() => { stop(); setOpenKey(null); setPieceId(e.id); }} title={e.source}>
              <b>{e.title}</b><span>{e.composer} · <em>{e.level}</em></span>
            </button>
          ))}
          {saved.length > 0 && <h3>Your scores</h3>}
          {saved.map((e) => (
            <div key={e.key} className={`pieceitem saved ${pieceId === "saved" && openKey === e.key ? "on" : ""}`} role="button" tabIndex={0}
              onClick={() => openScore(e, null)} onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && openScore(e, null)}>
              <b>{e.name}</b><span>Saved {new Date(e.savedAt).toLocaleDateString()} · in this browser only</span>
              <button className="del" aria-label={`Delete ${e.name}`} onClick={(ev) => { ev.stopPropagation(); void deleteSaved(e.key); setSaved((xs) => xs.filter((x) => x.key !== e.key)); if (openKey === e.key) setOpenKey(null); }}>×</button>
            </div>
          ))}
          <label className={`pieceitem upload ${pieceId === "upload" ? "on" : ""}`}>
            <b>Upload a PDF…</b><span>Printed music, up to 8 pages. Sent to the score reader and deleted after reading.</span>
            <input type="file" accept="application/pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onUpload(f); }} />
          </label>
        </div>
        {score && ranged && chosen && (
          <>
            <h3>Practice</h3>
            <div className="controls side-controls">
              <label>Layer<span className="layers" role="radiogroup" aria-label="Layer">{LAYERS.map((l) => (
                <button key={l.level} role="radio" aria-checked={level === l.level} className={level === l.level ? "on" : ""} onClick={() => setLevel(l.level)}><b>{l.level}</b>{l.label.replace(/^\d · /, "")}</button>
              ))}</span></label>
              <label>Hands<span className="seg hands" role="radiogroup" aria-label="Hands">{([["L", "Left"], ["both", "Both"], ["R", "Right"]] as [HandChoice, string][]).map(([v, t]) => (
                <button key={v} role="radio" aria-checked={hands === v} className={`${v} ${hands === v ? "on" : ""}`} onClick={() => setHands(v)}>{t}</button>
              ))}</span></label>
              <label>Bars<span className="pair"><input type="number" min={1} max={to} value={from} onChange={(e) => setFrom(Math.max(1, Math.min(Number(e.target.value), to)))} />to<input type="number" min={from} max={score.bars.length} value={to} onChange={(e) => setTo(Math.max(from, Math.min(Number(e.target.value), score.bars.length)))} /></span></label>
              <label>Tempo<span className="pair"><input type="range" min={0.3} max={2} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} /><span>{Math.round(speed * 100)}%</span></span></label>
            </div>
            <h3>Fingering</h3>
            <div className="controls side-controls">
              <label>Hand<span className="sizes seg">{SIZES.map((s) => <button key={s.size} className={size === s.size ? "on" : ""} onClick={() => update({ handSize: s.size })}>{s.label}</button>)}</span></label>
              <a href="#/hand" className="muted measure">Measure your hand</a>
              {kbFit && <KeyboardFitView fit={kbFit} max={settings.keyboard?.max ?? null} />}
              <label>Highlight<select value={mark} onChange={(e) => setMark(e.target.value as typeof mark)}>
                <option value="added">What this layer adds</option><option value="size">Fingers that change, small vs large hand</option><option value="none">Nothing</option>
              </select></label>
            </div>
            <h3>Export</h3>
            <div className="exportbox">
              <p className="muted">This version only: layer {level}, bars {from}-{to}, {hands === "both" ? "both hands" : hands === "R" ? "right hand" : "left hand"}, with your fingering.</p>
              <button onClick={() => setPrintXml(exportDoc()?.xml ?? null)} disabled={printXml !== null}>{printXml !== null ? "Preparing…" : "Print or save as PDF"}</button>
              <button onClick={download}>Download MusicXML</button>
            </div>
          </>
        )}
      </aside>
      {printXml && createPortal(<div className="print-only"><SheetMusic xml={printXml} tick={null} fromTick={0} print onDrawn={() => setTimeout(() => window.print(), 300)} /></div>, document.body)}
      <div className="main">
      {loadMsg && <p className="status">{loadMsg}</p>}
      {pdf && <PdfPicker file={pdf} onCancel={() => setPdf(null)}
        onImages={(imgs, bands) => void readOrOpen(pdf, bands, () => submitImages(imgs), imgs.length === 1 ? "selection" : "selections")}
        onWholePdf={() => void readOrOpen(pdf, "whole", () => submitPdf(pdf), "pages")} />}
      {score && ranged && chosen && fing && (
        <>
          <div className="summary">
            <b>{score.title}</b> · {score.timeSignature.beats}/{score.timeSignature.beatType} · {score.tempoBpm} bpm · {chosen.notes.length} notes to play
            {bars && bars.needsReview > 0 && <> · <span className="warn-inline">{bars.needsReview} bar{bars.needsReview > 1 ? "s" : ""} need review ({bars.reviewBars.slice(0, 6).join(", ")}{bars.reviewBars.length > 6 ? "…" : ""})</span></>}
            {bars && bars.repaired > 0 && <> · {bars.repaired} repaired automatically</>}
          </div>
          <p className="muted viewnote">Black notes are this layer, with fingers. Grey notes are masked for now: they show where the full piece adds more. Click a note on the piano roll, or any bar listed below, to mark it on both.</p>
          <SheetMusic xml={sheetXml} tick={playTick ?? cue} fromTick={fromTick} markBar={sel ? sel.bar - from + 1 : null} onSeekBar={seekBar} />
          <PianoRoll score={chosen} added={added} fingers={fingers} flags={flags} playTick={playTick ?? cue} selected={selected} onSelect={setSelected} fromTick={fromTick} onSeek={seek} />
          <div className="legend"><span className="sw R" /> right hand <span className="sw L" /> left hand <span className="sw flag" /> flagged before you play · numbers are fingers (1 = thumb) · click a note to change its finger · click anywhere else on the sheet or the roll to play from there</div>
          {showAdded && level === 1 && <div className="layerdiff">Layer 1 is the starting point. Pick a higher layer to see what it adds.</div>}
          {showAdded && diff && (
            <div className="layerdiff">
              {diff.added.length === 0 ? <span>Layer {level} adds no notes to layer {level - 1} in these bars{diff.lengthChanged.length ? `; ${diff.lengthChanged.length} notes are played at their written length instead of held` : ""}.</span> : (
                <>
                  <b>Layer {level} adds {diff.added.length} note{diff.added.length > 1 ? "s" : ""}</b> to layer {level - 1} (orange on the sheet, outlined in green on the roll)
                  {diff.lengthChanged.length > 0 && <>, and {diff.lengthChanged.length} held note{diff.lengthChanged.length > 1 ? "s" : ""} go back to their written length</>}:
                  <span className="diffbars">{diff.byBar.map((b) => <button key={b.bar} className={`jump ${sel?.bar === b.bar ? "on" : ""}`} onClick={() => setSelected(diff.added.find((n) => n.bar === b.bar)!.id)}>bar {b.bar} <b>+{b.added}</b></button>)}</span>
                </>
              )}
            </div>
          )}
          {compare && (
            <div className="sizediff">
              {sizeDiff.length === 0 ? <span>Small and large hands use the same fingers in these bars.</span> : (
                <>
                  <b>{sizeDiff.length} note{sizeDiff.length > 1 ? "s" : ""} change finger with hand size</b> (orange on the sheet; numbers shown for a {size} hand):
                  <ul>{sizeDiff.slice(0, 10).map(({ n, small, large }) => <li key={n.id}><button className={`jump ${selected === n.id ? "on" : ""}`} onClick={() => setSelected(n.id)}>Bar {n.bar}, {noteName(n.midi, score.keyFifths)} ({n.hand === "L" ? "left" : "right"}): small <b>{small}</b>, large <b>{large}</b></button></li>)}</ul>
                </>
              )}
            </div>
          )}
          {sel && (
            <div className="override">
              {noteName(sel.midi, score.keyFifths)} in bar {sel.bar}, {sel.hand === "L" ? "left" : "right"} hand. Finger:
              {[1, 2, 3, 4, 5].map((f) => <button key={f} className={fingers[sel.id] === f ? "primary" : ""} onClick={() => setFixed((x) => ({ ...x, [sel.id]: f }))}>{f}</button>)}
              {fixed[sel.id] && <button onClick={() => setFixed(({ [sel.id]: _drop, ...rest }) => rest)}>Back to suggested</button>}
              <span className="muted">Neighbouring fingers are recomputed around your choice.</span>
            </div>
          )}
          {flags.length > 0 && (
            <details className="flags" open={flags.length <= 6}>
              <summary>{flags.length} passage{flags.length > 1 ? "s" : ""} flagged before you play</summary>
              <ul>{flags.filter((f, i) => flags.findIndex((g) => g.noteId === f.noteId && g.reason === f.reason) === i).map((f) => ({ f, n: ranged.notes.find((x) => x.id === f.noteId)! })).sort((a, b) => a.n.start - b.n.start).slice(0, 12).map(({ f }) => f).map((f) => { const n = ranged.notes.find((x) => x.id === f.noteId)!; return <li key={f.noteId + f.reason}><button className={`jump ${selected === f.noteId ? "on" : ""}`} onClick={() => setSelected(f.noteId)}>Bar {n.bar}: {noteName(n.midi, score.keyFifths)}, {reasonText(f.reason)}</button></li>; })}</ul>
            </details>
          )}
        </>
      )}
      </div>
    </section>
  );
}
