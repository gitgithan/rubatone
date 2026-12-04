import type { RunReport } from "../../core/report";

export function ReportView({ report, onRetry, onBack, onSlower, keyboardNote = null }: { report: RunReport; onRetry: () => void; onBack: () => void; onSlower: () => void; keyboardNote?: string | null }) {
  const r = report;
  return (
    <section className="panel report">
      <h1>How it went</h1>
      {keyboardNote && <p className="kbwarn">⌨ {keyboardNote} <a href="#/keys">Check your keyboard</a></p>}
      <div className="score-row">
        <div className="big-score"><b>{r.score}</b><span>out of 100</span></div>
        <div className="facts">
          <div><b>{r.hit}</b> of {r.notes} notes played</div>
          <div><b>{r.perfect}</b> right on the beat (within 50 ms)</div>
          <div>{r.hurried.length ? <>Hurried in bar {r.hurried.join(", ")}</> : "No hurried bars"} · {r.dragged.length ? <>dragged in bar {r.dragged.join(", ")}</> : "no dragged bars"}</div>
        </div>
      </div>
      <h3>Bar by bar</h3>
      <div className="bars">
        {r.bars.map((b) => {
          const tempo = b.meanOffsetMs === null ? "" : b.meanOffsetMs < -40 ? "hurried" : b.meanOffsetMs > 40 ? "dragged" : "";
          return (
            <div key={b.bar} className="bar" title={`Bar ${b.bar}: ${b.hit}/${b.notes} notes${b.meanOffsetMs !== null ? `, average ${Math.round(b.meanOffsetMs)} ms ${b.meanOffsetMs < 0 ? "early" : "late"}` : ""}`}>
              <div className="fill" style={{ height: `${b.accuracy}%`, background: b.accuracy >= 90 ? "#5fcf9c" : b.accuracy >= 70 ? "#f6b95a" : "#ef6f8a" }} />
              <span>{b.bar}</span>
              <em className={`speed ${tempo || "steady"}`} aria-label={tempo || "on time"}>{tempo === "hurried" ? "«" : tempo === "dragged" ? "»" : "\u00a0"}</em>
            </div>
          );
        })}
      </div>
      <div className="legend"><b>Colour = notes played:</b> <span className="sw good" /> 90% or more <span className="sw mid" /> 70-89% <span className="sw low" /> under 70%</div>
      <div className="legend"><b>Mark under the bar = timing:</b> <span className="speedkey hurried">«</span> hurried (early) <span className="speedkey dragged">»</span> dragged (late) · no mark = on time</div>
      <h3>What to do next</h3>
      {r.suggestions.length === 0 ? <p className="ok">Clean run. Try a fuller layer or a faster tempo.</p> : (
        <ol className="suggest">{r.suggestions.map((s, i) => <li key={i}><span className="area">{s.area}</span>{s.text}</li>)}</ol>
      )}
      <div className="row">
        <button className="primary" onClick={onRetry}>Play again</button>
        <button onClick={onSlower}>Slow down 10% and review</button>
        <button onClick={onBack}>Back to the score</button>
      </div>
    </section>
  );
}
