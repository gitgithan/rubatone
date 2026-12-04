"""Rubatone OMR service on Modal: PDF or line images in, one MusicXML per image out (homr and Audiveris, best reading kept)."""


import os
import subprocess
import tempfile
import time
from pathlib import Path

import sys

import modal

sys.path.insert(0, str(Path(__file__).parent))

app = modal.App("rubatone-omr")

PAGES = str(Path(__file__).parent / "pages.py")
# Three images, so each container loads only what it needs:
# light: the web endpoint and job coordinators (they only validate, spawn and wait);
# render: PDF pages to PNG; reader: homr (and Audiveris, below), with its model weights baked in so a fresh container does not
# download them from GitHub before reading (`homr --init`).
light = modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]", "python-multipart").add_local_file(PAGES, "/root/pages.py")
render_image = modal.Image.debian_slim(python_version="3.11").pip_install("pymupdf").add_local_file(PAGES, "/root/pages.py")
reader = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install("homr[cpu]==0.7.1")  # pinned: 0.7 moved onnxruntime into the cpu extra
    .run_commands("homr --init")
    .pip_install("numpy", "pillow")  # for the staff check in pages.py (after homr, so its layer stays cached)
    .add_local_file(PAGES, "/root/pages.py")
)
# Audiveris 5.11 (AGPL, run unmodified as a separate program) is the second reading engine. The .deb is unpacked with
# dpkg-deb because its post-install script needs a desktop; it still loads GTK in batch mode, hence libgtk-3.
AUDIVERIS_DEB = "https://github.com/Audiveris/audiveris/releases/download/5.11.0/Audiveris-5.11.0-ubuntu24.04-x86_64.deb"
audiveris_image = (
    modal.Image.from_registry("ubuntu:24.04", add_python="3.11")
    .apt_install("wget", "ca-certificates", "fontconfig", "libfreetype6", "fonts-dejavu-core", "libasound2t64", "libxi6", "libxrender1", "libxtst6", "libgl1", "libgtk-3-0t64")
    .run_commands(f"wget -q -O /tmp/a.deb {AUDIVERIS_DEB} && dpkg-deb -x /tmp/a.deb / && rm /tmp/a.deb && test -x /opt/audiveris/bin/Audiveris")
    .pip_install("numpy", "pillow")
    .add_local_file(PAGES, "/root/pages.py")
)
# Keep one reader always warm only when deployed with READER_WARM=1 (e.g. while recording a demo); otherwise readers
# stay warm for 20 minutes after their last use, so only the first reading of a session starts cold.
READER_WARM = int(os.environ.get("READER_WARM", "0"))
# Off: on the Mulan score the two engines disagree on about half of the pitches, and the chooser only checks that bars
# add up in time, not that pitches are right, so Audiveris readings could win and be worse. See docs/omr-comparison.md.
USE_AUDIVERIS = False
AUDIVERIS_WAIT = 150  # seconds from the start of a job that Audiveris is given before homr alone is used

# Stable error codes -> HTTP status. Mirrored in src/core/contracts.ts.
ERRORS = {
    "NOT_PDF": 400,
    "ENCRYPTED_PDF": 422,
    "TOO_LARGE": 413,
    "TOO_MANY_PAGES": 422,
    "PAGE_TOO_LARGE": 422,
    "RENDER_FAILED": 422,
    "OMR_FAILED": 502,
    "JOB_NOT_FOUND": 404,
    "RATE_LIMITED": 429,
    "NOT_PNG": 400,
    "TOO_MANY_IMAGES": 422,
    "IMAGE_TOO_SMALL": 422,
    "NOT_SHEET_MUSIC": 422,
}
JOBS_PER_DAY = 200       # whole service; bounds Modal cost if the URL is abused
JOBS_PER_IP_PER_DAY = 20
ALLOWED_ORIGINS = r"https?://(localhost|127\.0\.0\.1)(:\d+)?|https://([a-z0-9-]+\.)?rubatone\.pages\.dev"


def envelope(code: str, message: str, retryable: bool = False, details: dict | None = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details or {}, "retryable": retryable}}


@app.function(image=reader, cpu=2, memory=4096, timeout=600, scaledown_window=1200, min_containers=READER_WARM)
def read_page(png: bytes) -> str:
    """Run homr on one page image and return MusicXML text, or "" when the image has no five-line staves."""
    from pages import staves_in_png

    if staves_in_png(png) == 0:
        print("read_page: no staves, skipped homr")
        return ""
    d = Path(tempfile.mkdtemp())
    img = d / "page.png"
    img.write_bytes(png)
    r = subprocess.run(["homr", str(img)], capture_output=True, text=True, timeout=540, cwd=d)
    hits = sorted(d.rglob("*.musicxml"))
    if not hits and "No noteheads or clefs found" in r.stdout + r.stderr:
        return ""  # homr's own verdict: not sheet music (second line of the staff guard)
    if not hits:
        raise RuntimeError(f"homr wrote no MusicXML (exit {r.returncode}): {(r.stdout + r.stderr)[-400:]}")
    return hits[0].read_text(encoding="utf-8", errors="replace")


@app.function(image=audiveris_image, cpu=2, memory=4096, timeout=300, scaledown_window=1200, min_containers=READER_WARM if USE_AUDIVERIS else 0)
def read_audiveris(png: bytes) -> str:
    """Run Audiveris on one image and return MusicXML text, or "" if it found no staves or failed."""
    import io
    import zipfile

    from pages import staves_in_png

    try:
        if staves_in_png(png) == 0:
            return ""
        d = Path(tempfile.mkdtemp())
        (d / "page.png").write_bytes(png)
        env = {**os.environ, "HOME": str(d)}
        subprocess.run(["/opt/audiveris/bin/Audiveris", "-batch", "-export", "-output", str(d / "out"), str(d / "page.png")],
                       capture_output=True, text=True, timeout=240, cwd=d, env=env)
        for f in sorted((d / "out").rglob("*.mxl")):
            z = zipfile.ZipFile(io.BytesIO(f.read_bytes()))
            name = next(n for n in z.namelist() if n.endswith(".xml") and not n.startswith("META"))
            xml = z.read(name).decode("utf-8", "replace")
            if "<note" in xml:
                return xml
        return ""
    except Exception as e:
        print(f"audiveris failed: {e!r}")  # server log only
        return ""


@app.function(image=render_image, cpu=1, memory=2048, timeout=120, scaledown_window=1200)
def render(pdf: bytes) -> list[bytes]:
    from pages import render_pages

    return render_pages(pdf)


progress = modal.Dict.from_name("rubatone-omr-progress", create_if_missing=True)


def run_pipeline(pdf: bytes, job: str | None = None) -> dict:
    """Validate, render, fan out one container per page. Raises PipelineError with a code.

    When job is given, progress[job] holds {"pages": n, "done": k} while pages are read.
    """
    from pages import UploadError, validate_upload

    try:
        validate_upload(pdf)
    except UploadError as e:
        raise PipelineError(e.code, e.message)
    try:
        pngs = render.remote(pdf)
    except UploadError as e:
        raise PipelineError(e.code, e.message)
    except Exception as e:
        print(f"render failed: {e!r}")  # server log only
        raise PipelineError("RENDER_FAILED", "The PDF could not be turned into page images.")
    return read_all(pngs, job, selections=False)


def read_all(pngs: list[bytes], job: str | None = None, selections: bool = True) -> dict:
    """Read every image with both engines in parallel and keep the better reading of each. Order follows `pngs`.

    homr and Audiveris run in their own containers for every image. The better reading is the one whose bars add
    up (pages.choose_reading). Audiveris is given until AUDIVERIS_WAIT seconds after the start; if it is late or
    fails, homr's reading is used alone, so a slow second engine never blocks a result.
    """
    from pages import UploadError, choose_reading, keep_readings

    t0 = time.time()
    if job:
        progress[job] = {"pages": len(pngs), "done": 0}
    homr = [read_page.spawn(p) for p in pngs]
    audi = [read_audiveris.spawn(p) for p in pngs] if USE_AUDIVERIS else []
    xmls: list[str] = []
    engines: list[str] = []
    crashed = 0
    for i in range(len(pngs)):
        try:
            h = homr[i].get()
        except Exception as e:
            print(f"read_page failed: {e!r}")  # server log only; never sent to clients
            h, crashed = "", crashed + 1
        a = ""
        if USE_AUDIVERIS:
            try:
                a = audi[i].get(timeout=max(1.0, AUDIVERIS_WAIT - (time.time() - t0)))
            except Exception as e:
                print(f"audiveris late or failed: {e!r}")
        best = choose_reading([h, a])
        xmls.append(best)
        engines.append("homr" if best == h and best else "audiveris" if best else "none")
        if job:
            progress[job] = {"pages": len(pngs), "done": len(xmls)}
    print(f"read_all engines {engines}")
    if not any(xmls) and crashed == len(pngs):
        raise PipelineError("OMR_FAILED", "Could not read the score. Try a cleaner scan, or an example piece.", True)
    try:
        xmls = keep_readings(xmls, selections)
    except UploadError as e:
        raise PipelineError(e.code, e.message)
    return {
        "pages": [{"page": i + 1, "musicxml": x} for i, x in enumerate(xmls)],
        "seconds": round(time.time() - t0, 1),
    }


@app.function(image=light, cpu=0.125, memory=256, timeout=900)
def pipeline(pdf: bytes, job: str) -> dict:
    """Server-side job: returns the result, or an error envelope instead of raising."""
    try:
        return run_pipeline(pdf, job)
    except PipelineError as e:
        return envelope(e.code, e.message, e.retryable)


@app.function(image=light, cpu=0.125, memory=256, timeout=900)
def pipeline_images(pngs: list[bytes], job: str) -> dict:
    """Server-side job for selected line images (already validated)."""
    try:
        return read_all(pngs, job)
    except PipelineError as e:
        return envelope(e.code, e.message, e.retryable)


class PipelineError(Exception):
    def __init__(self, code: str, message: str, retryable: bool = False):
        super().__init__(message)
        self.code, self.message, self.retryable = code, message, retryable


@app.function(image=light, cpu=0.125, memory=256, timeout=900, min_containers=1)  # always warm: about $5 a month
@modal.asgi_app()
def web():
    from fastapi import FastAPI, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import JSONResponse

    api = FastAPI()
    api.add_middleware(CORSMiddleware, allow_origin_regex=ALLOWED_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["content-type"])

    @api.post("/")
    async def submit(request: Request):
        """Accept a PDF as the raw body (or multipart field "file") and start a job. Poll GET /jobs/{id}."""
        import datetime
        import uuid

        from pages import MAX_BYTES, UploadError, validate_upload

        def fail(code: str, message: str, retryable: bool = False):
            return JSONResponse(envelope(code, message, retryable), status_code=ERRORS[code])

        try:
            declared = int(request.headers.get("content-length", "0"))
        except ValueError:
            declared = 0
        if declared > MAX_BYTES + 64_000:
            return fail("TOO_LARGE", f"The file is larger than {MAX_BYTES // 1_000_000} MB.")
        ctype = request.headers.get("content-type", "")
        if ctype.startswith("multipart/form-data"):
            if not declared:
                return fail("TOO_LARGE", "Send a Content-Length header.")
            form = await request.form()
            f = form.get("file")
            data = await f.read() if f is not None and hasattr(f, "read") else b""
        else:
            buf = bytearray()
            async for chunk in request.stream():  # cap while reading; never buffer an unbounded body
                buf += chunk
                if len(buf) > MAX_BYTES:
                    return fail("TOO_LARGE", f"The file is larger than {MAX_BYTES // 1_000_000} MB.")
            data = bytes(buf)
        try:
            validate_upload(data)
        except UploadError as e:
            return fail(e.code, e.message)

        return await start(request, pipeline, data)

    async def start(request: Request, fn, payload):
        """Apply the daily caps, then spawn `fn(payload, job)` and return 202 {job}."""
        import datetime
        import uuid

        t0 = time.time()
        # Daily caps. The client IP header is set by Modal's proxy  # UNVERIFIED header name
        day = datetime.date.today().isoformat()
        ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?"))
        total = await progress.get.aio(f"day:{day}") or 0
        mine = await progress.get.aio(f"ip:{day}:{ip}") or 0
        if total >= JOBS_PER_DAY or mine >= JOBS_PER_IP_PER_DAY:
            return JSONResponse(envelope("RATE_LIMITED", "Too many scores read today. Please try again tomorrow, or use an example piece.", True), status_code=429)
        await progress.put.aio(f"day:{day}", total + 1)
        await progress.put.aio(f"ip:{day}:{ip}", mine + 1)

        t1 = time.time()
        job = uuid.uuid4().hex
        await progress.put.aio(job, {"pages": None, "done": 0})  # before spawn, so the job never overwrites newer progress
        t2 = time.time()
        call = await fn.spawn.aio(payload, job)
        t3 = time.time()
        await progress.put.aio(job + ":call", call.object_id)
        print(f"timing submit: caps {t1 - t0:.2f}s job {t2 - t1:.2f}s spawn {t3 - t2:.2f}s total {time.time() - t0:.2f}s")
        return JSONResponse({"job": job, "status": "running"}, status_code=202)

    @api.post("/images")
    async def submit_images(request: Request):
        """Accept selected lines of music as PNG files (multipart field "image", in reading order) and start a job."""
        from pages import MAX_BYTES, UploadError, validate_images

        def fail(code: str, message: str, retryable: bool = False):
            return JSONResponse(envelope(code, message, retryable), status_code=ERRORS[code])

        try:
            declared = int(request.headers.get("content-length", "0"))
        except ValueError:
            declared = 0
        if not declared:
            return fail("TOO_LARGE", "Send a Content-Length header.")
        if declared > MAX_BYTES + 64_000:
            return fail("TOO_LARGE", f"The images are larger than {MAX_BYTES // 1_000_000} MB.")
        if not request.headers.get("content-type", "").startswith("multipart/form-data"):
            return fail("NOT_PNG", "Send the images as multipart/form-data, field \"image\".")
        ta = time.time()
        form = await request.form()
        images = [await f.read() for f in form.getlist("image") if hasattr(f, "read")]
        tb = time.time()
        try:
            validate_images(images)
        except UploadError as e:
            return fail(e.code, e.message)
        print(f"timing images: form {tb - ta:.2f}s validate {time.time() - tb:.2f}s bytes {sum(map(len, images))}")
        return await start(request, pipeline_images, images)

    @api.get("/jobs/{job}")
    async def status(job: str):
        """Return {"status": "running", "pages", "done"} or {"status": "done", ...result} or an error envelope."""
        import re

        if not re.fullmatch(r"[0-9a-f]{32}", job):
            return JSONResponse(envelope("JOB_NOT_FOUND", "No such job."), status_code=404)
        info = await progress.get.aio(job)
        if not info:
            return JSONResponse(envelope("JOB_NOT_FOUND", "No such job."), status_code=404)
        call_id = await progress.get.aio(job + ":call")
        if not call_id:
            return {"status": "running", "pages": None, "done": 0}
        try:
            res = await modal.FunctionCall.from_id(call_id).get.aio(timeout=0)
        except TimeoutError:
            return {"status": "running", "pages": info.get("pages"), "done": info.get("done", 0)}
        except Exception as e:
            print(f"job {job} result unavailable: {e!r}")  # server log only
            return JSONResponse(envelope("OMR_FAILED", "The result is no longer available. Please upload again.", True), status_code=502)
        # Done: forget the job (design: uploads are not kept beyond the job).
        for k in (job, job + ":call"):
            try:
                await progress.pop.aio(k)
            except Exception:  # already gone
                pass
        if "error" in res:
            return JSONResponse(res, status_code=ERRORS.get(res["error"]["code"], 502))
        return {"status": "done", **res}

    return api


@app.local_entrypoint()
def smoke(pdf: str):
    """Run the whole pipeline on Modal for one PDF. Polls in short waits: one long-held call drops on flaky links."""
    import uuid

    data = Path(pdf).read_bytes()
    out = Path("/tmp/omr-smoke")
    out.mkdir(exist_ok=True)
    t0 = time.time()
    job = uuid.uuid4().hex
    call = pipeline.spawn(data, job)
    while True:
        try:
            res = call.get(timeout=20)
            break
        except TimeoutError:
            print(f"running {time.time() - t0:.0f}s progress={progress.get(job)}", flush=True)
    if "error" in res:
        print("error:", res["error"])
        return
    for p in res["pages"]:
        path = out / f"page-{p['page']}.musicxml"
        path.write_text(p["musicxml"], encoding="utf-8")
        print(f"page {p['page']}: {len(p['musicxml'])} chars -> {path}")
    print(f"pages={len(res['pages'])} seconds={res['seconds']} wall={time.time() - t0:.1f}")
