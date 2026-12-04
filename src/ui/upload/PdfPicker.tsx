import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { bandFromDrag, minBandFraction, normalizeBands, MAX_BANDS, READ_DPI, type Band } from "../../core/crop";
import { findStaves, rowDarknessDeskewed } from "../../core/staves";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
type Doc = Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;

const MAX_PAGES = 8, THUMB_W = 120, VIEW_W = 860, MAX_PIXELS = 40_000_000;

async function renderTo(doc: Doc, n: number, width: number, canvas: HTMLCanvasElement) {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
  await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
  return page.getViewport({ scale: 1 }).height;
}

/** Five-line staves on a canvas drawn at `dpi` (R12 guard: is this sheet music?). */
function stavesOn(c: HTMLCanvasElement, dpi: number): number {
  return findStaves(rowDarknessDeskewed(c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data, c.width, c.height), dpi);
}

/** Pages (1-based) of the first `pages` that have at least one staff, checked at a low resolution. */
async function musicPages(doc: Doc, pages: number): Promise<number[]> {
  const out: number[] = [];
  for (let n = 1; n <= pages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 150 / 72 });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
    if (stavesOn(c, 150) > 0) out.push(n);
  }
  return out;
}

/** Crop each band from its page rendered at READ_DPI, as PNG blobs in reading order, with the staves found in each. */
async function cropBands(doc: Doc, bands: Band[]): Promise<{ images: Blob[]; staves: number[] }> {
  const out: Blob[] = [], staves: number[] = [];
  for (const b of bands) {
    const page = await doc.getPage(b.page);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(READ_DPI / 72, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
    const vp = page.getViewport({ scale });
    const full = document.createElement("canvas");
    full.width = Math.round(vp.width); full.height = Math.round(vp.height);
    const ctx = full.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, full.width, full.height);
    await page.render({ canvas: full, canvasContext: ctx, viewport: vp }).promise;
    const y = Math.floor(b.top * full.height), h = Math.max(1, Math.ceil((b.bottom - b.top) * full.height));
    const crop = document.createElement("canvas");
    crop.width = full.width; crop.height = h;
    crop.getContext("2d")!.drawImage(full, 0, y, full.width, h, 0, 0, full.width, h);
    staves.push(stavesOn(crop, scale * 72));
    out.push(await new Promise<Blob>((res, rej) => crop.toBlob((x) => (x ? res(x) : rej(new Error("Could not make an image of the selection."))), "image/png")));
  }
  return { images: out, staves };
}

/**
 * PDF preview (R12): pick a page, drag over the lines of music to learn, then read only those, each in parallel.
 * Whole lines only: a crop that starts mid-line loses the clef and key signature.
 */
export function PdfPicker({ file, onImages, onWholePdf, onCancel }: {
  file: File; onImages: (images: Blob[], bands: Band[]) => void; onWholePdf: () => void; onCancel: () => void;
}) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [bands, setBands] = useState<Band[]>([]);
  const [drag, setDrag] = useState<{ y0: number; y1: number } | null>(null);
  const [heightPt, setHeightPt] = useState(842);
  const [busy, setBusy] = useState(false);
  const view = useRef<HTMLCanvasElement>(null);
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);

  useEffect(() => {
    let live = true;
    void file.arrayBuffer().then((buf) => pdfjs.getDocument({ data: new Uint8Array(buf) }).promise).then((d) => {
      if (!live) return;
      if (d.numPages > MAX_PAGES) { setErr(`This PDF has ${d.numPages} pages; the limit is ${MAX_PAGES}. Only the first ${MAX_PAGES} are shown.`); }
      setDoc(d);
    }).catch(() => live && setErr("This file could not be opened as a PDF."));
    return () => { live = false; };
  }, [file]);

  const pages = doc ? Math.min(doc.numPages, MAX_PAGES) : 0;
  useEffect(() => {
    if (!doc) return;
    for (let n = 1; n <= pages; n++) { const c = thumbs.current[n - 1]; if (c) void renderTo(doc, n, THUMB_W, c); }
  }, [doc, pages]);
  useEffect(() => {
    if (doc && view.current) void renderTo(doc, page, VIEW_W, view.current).then(setHeightPt);
  }, [doc, page]);

  const minFrac = minBandFraction(heightPt);
  // The drag lives in a ref too, so the end handler never sees a stale state and a cancelled drag still finishes.
  const dragRef = useRef<{ y0: number; y1: number } | null>(null);
  const finish = () => { const d = dragRef.current; dragRef.current = null; setDrag(null); if (d) add(bandFromDrag(page, d.y0, d.y1, minFrac)); };
  const add = (b: Band) => setBands((bs) => normalizeBands([...bs, b]).slice(0, MAX_BANDS));
  const onPage = bands.filter((b) => b.page === page);
  const ordered = normalizeBands(bands);

  const read = async () => {
    if (!doc || ordered.length === 0) return;
    setBusy(true); setErr(null);
    try {
      const { images, staves } = await cropBands(doc, ordered);
      // Guard: never upload a selection that has no five-line staff (text, a photo, a blank margin).
      const bad = staves.flatMap((k, i) => (k === 0 ? [i + 1] : []));
      if (bad.length) {
        setErr(`Selection${bad.length > 1 ? "s" : ""} ${bad.join(", ")} ${bad.length > 1 ? "do" : "does"} not look like sheet music: no five-line staff was found. Drag over whole lines of music, including all five lines of each staff. Nothing was uploaded.`);
        setBusy(false); return;
      }
      onImages(images, ordered);
    } catch (e) { setErr(String(e)); setBusy(false); }
  };
  const readWhole = async () => {
    if (!doc) return;
    setBusy(true); setErr(null);
    try {
      const ok = await musicPages(doc, pages);
      if (ok.length === 0) {
        setErr("This PDF does not look like printed sheet music: no page has five-line staves. Nothing was uploaded. Try another file, or an example piece.");
        setBusy(false); return;
      }
      onWholePdf();
    } catch (e) { setErr(String(e)); setBusy(false); }
  };

  return (
    <div className="picker">
      <div className="picker-head">
        <div><b>{file.name}</b> · drag across the lines of music you want to learn. Each selection is read at the same time, so fewer lines read faster.
          <div className="muted">Select whole lines (staff systems), left to right; then narrow to bars with the Bars control.</div></div>
        <button onClick={onCancel}>Cancel</button>
      </div>
      {err && <p className="warn">{err}</p>}
      <div className="picker-body">
        <div className="thumbs" role="listbox" aria-label="Pages">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button key={n} role="option" aria-selected={n === page} className={`thumb ${n === page ? "on" : ""}`} onClick={() => setPage(n)}>
              <canvas ref={(c) => { thumbs.current[n - 1] = c; }} />
              <span>Page {n}{bands.some((b) => b.page === n) ? ` · ${bands.filter((b) => b.page === n).length} selected` : ""}</span>
            </button>
          ))}
        </div>
        <div className="pageview">
          <div className="pagebox" style={{ width: VIEW_W }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              const box = e.currentTarget.getBoundingClientRect(), at = (y: number) => (y - box.top) / box.height;
              dragRef.current = { y0: at(e.clientY), y1: at(e.clientY) }; setDrag(dragRef.current);
              // Follow the pointer on the window, so a release anywhere ends the drag.
              const move = (ev: PointerEvent) => { if (dragRef.current) { dragRef.current = { ...dragRef.current, y1: at(ev.clientY) }; setDrag(dragRef.current); } };
              const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); finish(); };
              window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
            }}>
            <canvas ref={view} />
            {onPage.map((b, i) => (
              <div key={i} className="band" style={{ top: `${b.top * 100}%`, height: `${(b.bottom - b.top) * 100}%` }}>
                <span>{ordered.indexOf(ordered.find((o) => o.page === b.page && o.top === b.top)!) + 1}</span>
                <button aria-label="Remove this selection" onPointerDown={(e) => e.stopPropagation()} onClick={() => setBands((bs) => bs.filter((x) => x !== b))}>×</button>
              </div>
            ))}
            {drag && <div className="band drawing" style={{ top: `${Math.min(drag.y0, drag.y1) * 100}%`, height: `${Math.abs(drag.y1 - drag.y0) * 100}%` }} />}
          </div>
        </div>
      </div>
      <div className="picker-foot">
        <button onClick={() => add({ page, top: 0, bottom: 1 })}>Select whole page {page}</button>
        <button onClick={() => setBands((bs) => bs.filter((b) => b.page !== page))} disabled={onPage.length === 0}>Clear page {page}</button>
        <span className="muted">{ordered.length} of {MAX_BANDS} selections</span>
        <span className="grow" />
        <button onClick={() => void readWhole()} disabled={busy || !doc}>Read the whole PDF (slower)</button>
        <button className="primary" onClick={() => void read()} disabled={busy || ordered.length === 0}>{busy ? "Preparing…" : `Read ${ordered.length || ""} selection${ordered.length === 1 ? "" : "s"} →`}</button>
      </div>
    </div>
  );
}
