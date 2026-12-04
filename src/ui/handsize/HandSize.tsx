import { useEffect, useMemo, useState } from "react";
import {
  BLACK_LEN_MM, CARD_MM, REACH_MARKERS, WHITE_LEN_MM, keyboardGeometry, keyboardWidthMm, pxPerMm, reachMm, sizeFromReach,
} from "../../core/handsize";
import type { HandSize } from "../../core/types";
import type { Settings } from "../app/settings";

const CARD_RATIO = 53.98 / CARD_MM;
const DEFAULT_CARD_PX = Math.round(CARD_MM * (96 / 25.4)); // CSS reference pixel: 96 per inch
const SIZES: { size: HandSize; label: string; reach: string }[] = [
  { size: "small", label: "Small", reach: "an octave (C to C)" },
  { size: "medium", label: "Medium", reach: "a ninth (C to D)" },
  { size: "large", label: "Large", reach: "a tenth (C to E)" },
];

export function HandSizeCheck({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [step, setStep] = useState<"calibrate" | "measure">(settings.pxPerMm ? "measure" : "calibrate");
  const [cardPx, setCardPx] = useState(settings.pxPerMm ? settings.pxPerMm * CARD_MM : DEFAULT_CARD_PX);
  const [reach, setReach] = useState<number | null>(null);
  const [vw, setVw] = useState(innerWidth);
  useEffect(() => { const on = () => setVw(innerWidth); addEventListener("resize", on); return () => removeEventListener("resize", on); }, []);

  const ppm = pxPerMm(cardPx);
  const keys = useMemo(() => keyboardGeometry(16), []);
  const widthPx = keyboardWidthMm(16) * ppm;
  const fits = widthPx + 48 <= vw;
  const found = reach === null ? null : sizeFromReach(reach);
  /** Measuring a reach sets the hand size straight away, the same for every size. */
  const measure = (semitone: number) => { setReach(semitone); update({ handSize: sizeFromReach(semitone) }); };

  return (
    <section className="panel">
      <h1>Measure your hand</h1>
      <ol className="steps">
        <li className={step === "calibrate" ? "on" : "done"} onClick={() => setStep("calibrate")}>Calibrate screen</li>
        <li className={step === "measure" ? "on" : ""}>Lay your hand on the keys</li>
      </ol>

      {step === "calibrate" && (
        <div>
          <p>Your screen does not tell the browser how big its pixels are. Hold any bank card (or ID card) flat against the screen and drag the slider until the outline is exactly as wide as the card.</p>
          <div className="card-outline" style={{ width: cardPx, height: cardPx * CARD_RATIO }}>
            <span>85.6 mm</span>
          </div>
          <div className="row">
            <button onClick={() => setCardPx((v) => Math.max(120, v - 1))}>−</button>
            <input type="range" min={120} max={900} step={0.5} value={cardPx} onChange={(e) => setCardPx(Number(e.target.value))} />
            <button onClick={() => setCardPx((v) => Math.min(900, v + 1))}>+</button>
            <button className="primary" onClick={() => { update({ pxPerMm: ppm }); setStep("measure"); }}>The card matches</button>
          </div>
        </div>
      )}

      {step === "measure" && (
        <div>
          <p>These keys are drawn at real piano width (each white key 23.5 mm). Put your <b>right thumb on the first C</b>, stretch comfortably (no strain), and <b>click the furthest key your little finger reaches</b>.</p>
          {!fits && (
            <p className="warn">Your window is too narrow to show a tenth at real size. Widen the window or zoom out, recalibrate, or pick your size below.</p>
          )}
          <div className="kbd-wrap">
            <svg width={widthPx} height={(WHITE_LEN_MM + 14) * ppm} className="kbd" role="img" aria-label="Real-size piano keys from C to E a tenth above">
              {REACH_MARKERS.map((m) => {
                const k = keys.find((g) => g.semitone === m.semitone)!;
                return (
                  <text key={m.label} x={(k.xMm + k.widthMm / 2) * ppm} y={9 * ppm} textAnchor="middle" className={`marker ${found === m.size && reach! >= m.semitone ? "hit" : ""}`} style={{ fontSize: Math.max(11, 4 * ppm) }}>
                    {m.label} · {m.size[0]!.toUpperCase()}
                  </text>
                );
              })}
              <g transform={`translate(0 ${14 * ppm})`}>
                {keys.filter((k) => !k.black).map((k) => (
                  <rect key={k.semitone} x={k.xMm * ppm} y={0} width={k.widthMm * ppm} height={WHITE_LEN_MM * ppm}
                    className={`white ${reach === k.semitone ? "sel" : ""} ${reach !== null && k.semitone <= reach ? "in" : ""} ${k.semitone === 0 ? "thumb" : ""}`}
                    onClick={() => measure(k.semitone)} />
                ))}
                {keys.filter((k) => k.black).map((k) => (
                  <rect key={k.semitone} x={k.xMm * ppm} y={0} width={k.widthMm * ppm} height={BLACK_LEN_MM * ppm}
                    className={`black ${reach === k.semitone ? "sel" : ""}`} onClick={() => measure(k.semitone)} />
                ))}
                <text x={11.75 * ppm} y={(WHITE_LEN_MM - 8) * ppm} textAnchor="middle" className="thumb-label" style={{ fontSize: Math.max(11, 3.5 * ppm) }}>thumb</text>
              </g>
            </svg>
          </div>
          {reach !== null && found && (
            <p className="result">
              Reach: <b>{(reachMm(reach) / 10).toFixed(1)} cm</b> ({reach} semitones) → <b>{found}</b> hand
              {reach < 12 && <> — less than an octave, so expect some octave passages to be flagged.</>}
            </p>
          )}
          <div className="row">
            {SIZES.map((s) => (
              <button key={s.size} className={(found ?? settings.handSize) === s.size ? "primary" : ""} onClick={() => update({ handSize: s.size })}>
                {settings.handSize === s.size ? "✓ " : ""}{s.label}: {s.reach}
              </button>
            ))}
          </div>
          {settings.handSize && <p className="ok">Fingering will be computed for a <b>{settings.handSize}</b> hand.</p>}
        </div>
      )}
    </section>
  );
}
