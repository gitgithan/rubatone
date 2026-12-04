import { useEffect, useRef, useState } from "react";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { PPQ } from "../../core/types";

/** Renders notation MusicXML (R10.1) and moves a cursor to `tick` (R10.3). `fromTick` is the tick of the first bar shown. */
export function SheetMusic({ xml, tick, fromTick, compact = false }: { xml: string; tick: number | null; fromTick: number; compact?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const osmd = useRef<OpenSheetMusicDisplay | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!host.current) return;
    osmd.current = new OpenSheetMusicDisplay(host.current, {
      backend: "svg", autoResize: true, drawTitle: false, drawSubtitle: false, drawComposer: false, drawPartNames: false,
      drawMeasureNumbers: true, followCursor: true, autoBeam: true, colorStemsLikeNoteheads: true, drawingParameters: compact ? "compacttight" : "default",
      cursorsOptions: [{ type: 0, color: "#2e7d4f", alpha: 0.45, follow: true }],
    });
  }, [compact]);

  useEffect(() => {
    const o = osmd.current;
    if (!o) return;
    let live = true;
    setReady(false);
    o.load(xml).then(() => {
      if (!live) return;
      o.zoom = compact ? 0.75 : 0.9;
      o.render();
      o.cursor.reset(); o.cursor.hide();
      setReady(true); setErr(null);
    }).catch((e: unknown) => live && setErr(`Could not draw the sheet music: ${String(e)}`));
    return () => { live = false; };
  }, [xml]);

  useEffect(() => {
    const o = osmd.current;
    if (!o || !ready) return;
    const c = o.cursor;
    if (tick === null) { c.hide(); return; }
    const at = () => fromTick + c.iterator.currentTimeStamp.RealValue * 4 * PPQ;
    if (at() > tick + 1) c.reset();
    c.show();
    // Step forward while the next position has started.
    for (let guard = 0; guard < 2000 && !c.iterator.EndReached; guard++) {
      c.next();
      if (c.iterator.EndReached || at() > tick + 1) { c.previous(); break; }
    }
  }, [tick, ready, fromTick]);

  return (
    <div className={`sheet ${compact ? "compact" : ""}`}>
      {err && <p className="warn">{err}</p>}
      <div ref={host} />
    </div>
  );
}
