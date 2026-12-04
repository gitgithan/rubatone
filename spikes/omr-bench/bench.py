"""Spike: which sheet-music OCR (OMR) engine reads a piano PDF well enough, and how badly does a bad scan hurt?

Runs on Modal (not the laptop). Ground truth is the MIDI exported from the same LilyPond source.
Usage: modal run spikes/omr-bench/bench.py
Data (not committed): spikes/omr-bench/data/chopin_nocturne_op9_n2-a4.pdf and .mid
  from Mutopia Project, CC BY-SA 3.0, https://www.mutopiaproject.org/
"""

from __future__ import annotations

import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

import modal

app = modal.App("omr-bench")
COMMON = ["pymupdf", "music21", "numpy", "pillow", "opencv-python-headless"]


def _image(*pkgs: str) -> modal.Image:
    return (
        modal.Image.debian_slim(python_version="3.11")
        .apt_install("libgl1", "libglib2.0-0", "git")
        .pip_install(*COMMON, *pkgs)
    )


IMG_OEMER = _image("oemer")
IMG_HOMR = _image("homr")


# ----------------------------------------------------------------- helpers (run in container)
def render_page(pdf: bytes, variant: str) -> bytes:
    import cv2
    import fitz
    import numpy as np

    doc = fitz.open(stream=pdf, filetype="pdf")
    dpi = 300 if variant == "clean" else 150
    pix = doc[0].get_pixmap(dpi=dpi)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[:, :, :3].copy()
    if variant == "degraded":  # phone-photo-like: tilt, uneven light, noise, blur, jpeg
        h, w = img.shape[:2]
        m = cv2.getRotationMatrix2D((w / 2, h / 2), 1.5, 1.0)
        img = cv2.warpAffine(img, m, (w, h), borderValue=(235, 235, 235))
        grad = np.linspace(0.72, 1.0, w, dtype=np.float32)[None, :, None]
        img = np.clip(img.astype(np.float32) * grad, 0, 255)
        rng = np.random.default_rng(0)
        img = np.clip(img + rng.normal(0, 8, img.shape), 0, 255).astype(np.uint8)
        img = cv2.GaussianBlur(img, (0, 0), 0.8)
        ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 40])
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    ok, png = cv2.imencode(".png", img)
    return png.tobytes()


def score_notes(path: str) -> list[tuple[float, int]]:
    from music21 import converter

    s = converter.parse(path)
    out = []
    for n in s.flatten().notes:
        for p in n.pitches:
            out.append((float(n.offset), int(p.midi)))
    return out


def f1(gt: Counter, pred: Counter) -> dict:
    tp = sum((gt & pred).values())
    p = tp / max(sum(pred.values()), 1)
    r = tp / max(sum(gt.values()), 1)
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3) if p + r else 0.0}


def compare(pred_xml: str, midi_bytes: bytes) -> dict:
    d = Path(tempfile.mkdtemp())
    (d / "gt.mid").write_bytes(midi_bytes)
    (d / "pred.musicxml").write_text(pred_xml, encoding="utf-8")
    gt, pred = score_notes(str(d / "gt.mid")), score_notes(str(d / "pred.musicxml"))
    if not pred:
        return {"pred_notes": 0, "gt_notes_total": len(gt)}
    horizon = max(o for o, _ in pred) + 0.01
    gt_cut = [(o, m) for o, m in gt if o <= horizon]
    q = lambda xs: Counter((round(o * 4), m) for o, m in xs)  # onset to a sixteenth
    return {
        "pred_notes": len(pred),
        "gt_notes_in_range": len(gt_cut),
        "onset_and_pitch": f1(q(gt_cut), q(pred)),
        "pitch_only": f1(Counter(m for _, m in gt_cut), Counter(m for _, m in pred)),
    }


def bar_validity(xml: str) -> dict:
    """Share of bars whose written length equals the time signature. Needs no ground truth."""
    d = Path(tempfile.mkdtemp())
    (d / "p.musicxml").write_text(xml, encoding="utf-8")
    from music21 import converter, stream

    s = converter.parse(str(d / "p.musicxml"))
    ok = bad = 0
    for part in s.parts:
        for i, m in enumerate(part.getElementsByClass(stream.Measure)):
            full = m.barDuration.quarterLength
            got = m.highestTime
            if abs(got - full) < 1e-6 or (i == 0 and got < full):  # allow a pickup bar
                ok += 1
            else:
                bad += 1
    return {"bars_ok": ok, "bars_bad": bad, "bar_ok_ratio": round(ok / max(ok + bad, 1), 3)}


def run_tool(cmd: list[str], img_path: Path, find_xml) -> tuple[str, str]:
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=900, cwd=img_path.parent)
    log = (r.stdout + r.stderr)[-1500:]
    xml = find_xml(img_path.parent)
    return (xml.read_text(encoding="utf-8", errors="replace") if xml else ""), log


def _first(d: Path, pattern: str):
    hits = sorted(d.rglob(pattern))
    return hits[0] if hits else None


def bench(tool: str, pdf: bytes, midi: bytes, variant: str, piece: str = "") -> dict:
    import time

    d = Path(tempfile.mkdtemp())
    img = d / "page.png"
    img.write_bytes(render_page(pdf, variant))
    t0 = time.time()
    if tool == "oemer":
        xml, log = run_tool(["oemer", str(img), "-o", str(d / "out")], img, lambda p: _first(p, "*.musicxml"))
    else:
        xml, log = run_tool(["homr", str(img)], img, lambda p: _first(p, "*.musicxml"))
    res = {"piece": piece, "tool": tool, "variant": variant, "seconds": round(time.time() - t0, 1), "xml_chars": len(xml), "log_tail": log[-500:]}
    if xml:
        try:
            res.update(compare(xml, midi))
            res.update(bar_validity(xml))
        except Exception as e:  # report parse failures instead of hiding them
            res["compare_error"] = repr(e)
    res["_xml"] = xml
    return res


@app.function(image=IMG_OEMER, timeout=1500, cpu=4, memory=8192)
def run_oemer(pdf: bytes, midi: bytes, variant: str) -> dict:
    return bench("oemer", pdf, midi, variant)


@app.function(image=IMG_HOMR, timeout=1500, cpu=4, memory=8192)
def run_homr(pdf: bytes, midi: bytes, variant: str, piece: str = "") -> dict:
    return bench("homr", pdf, midi, variant, piece)


@app.local_entrypoint()
def main():
    here = Path(__file__).parent
    meta = json.loads((here / "data/pieces.json").read_text())
    out = here / "data/out"
    out.mkdir(exist_ok=True)
    handles = []
    for key in meta:
        pdf = (here / f"data/{key}.pdf").read_bytes()
        midi = (here / f"data/{key}.mid").read_bytes()
        for v in ("clean", "degraded"):
            handles.append((key, v, run_homr.spawn(pdf, midi, v, key)))
    summary = []
    for key, v, h in handles:
        try:
            res = h.get()
        except Exception as e:
            res = {"piece": key, "variant": v, "error": repr(e)[:600]}
        xml = res.pop("_xml", "")
        if xml:
            (out / f"{key}-{v}.musicxml").write_text(xml, encoding="utf-8")
        summary.append(res)
    (out / "summary2.json").write_text(json.dumps(summary, indent=1))
    for r in summary:
        print(r.get("piece"), r.get("variant"), "sec", r.get("seconds"), "pitchF1", (r.get("pitch_only") or {}).get("f1"), "bar_ok", r.get("bar_ok_ratio"), r.get("error", ""))
