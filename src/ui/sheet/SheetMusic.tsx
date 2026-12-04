import { useEffect, useRef, useState } from "react";
import { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { PPQ } from "../../core/types";

/** Renders notation MusicXML (R10.1) and moves a cursor to `tick` (R10.3). `fromTick` is the tick of the first bar shown. */
/** `markBar` (1-based, counted from the first bar shown) is shaded and scrolled into view. */
export function SheetMusic({ xml, tick, fromTick, compact = false, markBar = null, onSeekBar, print = false, onDrawn }: { xml: string; tick: number | null; fromTick: number; compact?: boolean; markBar?: number | null; onSeekBar?: (bar: number, fraction: number) => void; print?: boolean; onDrawn?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const osmd = useRef<OpenSheetMusicDisplay | null>(null);
  const [ready, setReady] = useState(false);
  // Bumped after every render, so overlays are redrawn on the new SVG even if `ready` never flips.
  const [drawn, setDrawn] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!host.current) return;
    osmd.current = new OpenSheetMusicDisplay(host.current, {
      backend: "svg", autoResize: !print, drawTitle: print, drawSubtitle: print, drawComposer: false, drawPartNames: false,
      drawMeasureNumbers: true, followCursor: true, autoBeam: true, colorStemsLikeNoteheads: true, drawingParameters: compact ? "compacttight" : "default",
      cursorsOptions: [{ type: 0, color: "#2e7d4f", alpha: 0.45, follow: true }],
    });
  }, [compact, print]);

  useEffect(() => {
    const o = osmd.current;
    if (!o) return;
    let live = true;
    setReady(false);
    o.load(xml).then(() => {
      if (!live) return;
      o.zoom = print ? 0.8 : compact ? 0.75 : 0.9;
      o.render();
      o.cursor.reset(); o.cursor.hide();
      setReady(true); setErr(null); setDrawn((d) => d + 1); onDrawn?.();
    }).catch((e: unknown) => live && setErr(`Could not draw the sheet music: ${String(e)}`));
    return () => { live = false; };
  }, [xml]);

  useEffect(() => {
    const o = osmd.current, svg = host.current?.querySelector("svg");
    if (!o || !ready || !svg) return;
    svg.querySelector(".bar-mark")?.remove();
    const staves = markBar ? o.GraphicSheet?.MeasureList?.[markBar - 1] : undefined;
    if (!staves || staves.length === 0) return;
    const boxes = staves.filter(Boolean).map((m) => m!.PositionAndShape);
    const u = 10 * o.zoom;
    const x = boxes[0]!.AbsolutePosition.x * u, w = boxes[0]!.Size.width * u;
    const top = Math.min(...boxes.map((b) => b.AbsolutePosition.y)) * u - 3.5 * u;
    const bottom = Math.max(...boxes.map((b) => b.AbsolutePosition.y + b.Size.height)) * u + 3.5 * u;
    const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    r.setAttribute("class", "bar-mark"); r.setAttribute("x", String(x)); r.setAttribute("y", String(top));
    r.setAttribute("width", String(w)); r.setAttribute("height", String(bottom - top)); r.setAttribute("rx", "6");
    svg.insertBefore(r, svg.firstChild);
    const box = host.current!.parentElement!;
    if (top < box.scrollTop || bottom > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - 30), behavior: "smooth" });
  }, [markBar, ready, drawn]);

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

  // Click on the sheet: find the bar under the pointer (1-based, counted from the first bar shown) and how far across it.
  const onClick = (e: React.MouseEvent) => {
    const o = osmd.current, svg = host.current?.querySelector("svg");
    if (!onSeekBar || !o || !svg) return;
    const r = svg.getBoundingClientRect(), u = 10 * o.zoom;
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const list = o.GraphicSheet?.MeasureList ?? [];
    for (let i = 0; i < list.length; i++) {
      const boxes = (list[i] ?? []).filter(Boolean).map((m) => m!.PositionAndShape);
      if (boxes.length === 0) continue;
      const x = boxes[0]!.AbsolutePosition.x * u, w = boxes[0]!.Size.width * u;
      const top = Math.min(...boxes.map((b) => b.AbsolutePosition.y)) * u - 3.5 * u;
      const bottom = Math.max(...boxes.map((b) => b.AbsolutePosition.y + b.Size.height)) * u + 3.5 * u;
      if (px >= x && px <= x + w && py >= top && py <= bottom) { onSeekBar(i + 1, (px - x) / w); return; }
    }
  };

  return (
    <div className={`sheet ${compact ? "compact" : ""} ${print ? "print" : ""} ${onSeekBar ? "seekable" : ""}`}>
      {err && <p className="warn">{err}</p>}
      <div ref={host} onClick={onClick} />
    </div>
  );
}
