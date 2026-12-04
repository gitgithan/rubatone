"""Rubatone OMR service on Modal: PDF in, one MusicXML per page out (homr)."""


import subprocess
import tempfile
import time
from pathlib import Path

import sys

import modal

sys.path.insert(0, str(Path(__file__).parent))

app = modal.App("rubatone-omr")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0")
    .pip_install("homr", "pymupdf", "fastapi[standard]", "python-multipart")
    .add_local_file(str(Path(__file__).parent / "pages.py"), "/root/pages.py")
)

ERRORS = {
    "NOT_PDF": 400,
    "TOO_LARGE": 413,
    "TOO_MANY_PAGES": 422,
    "OMR_FAILED": 502,
    "JOB_NOT_FOUND": 404,
}


def envelope(code: str, message: str, retryable: bool = False) -> dict:
    return {"error": {"code": code, "message": message, "retryable": retryable}}


@app.function(image=image, cpu=2, memory=4096, timeout=600)
def read_page(png: bytes) -> str:
    """Run homr on one page image and return MusicXML text."""
    d = Path(tempfile.mkdtemp())
    img = d / "page.png"
    img.write_bytes(png)
    r = subprocess.run(["homr", str(img)], capture_output=True, text=True, timeout=540, cwd=d)
    hits = sorted(d.rglob("*.musicxml"))
    if not hits:
        raise RuntimeError(f"homr wrote no MusicXML (exit {r.returncode}): {(r.stdout + r.stderr)[-400:]}")
    return hits[0].read_text(encoding="utf-8", errors="replace")


@app.function(image=image, cpu=1, memory=2048, timeout=120)
def render(pdf: bytes) -> list[bytes]:
    from pages import render_pages

    return render_pages(pdf)


progress = modal.Dict.from_name("rubatone-omr-progress", create_if_missing=True)


def run_pipeline(pdf: bytes, job: str | None = None) -> dict:
    """Validate, render, fan out one container per page. Raises PipelineError with a code.

    When job is given, progress[job] holds {"pages": n, "done": k} while pages are read.
    """
    from pages import validate_upload

    try:
        validate_upload(pdf)
    except ValueError as e:
        raise PipelineError("TOO_LARGE" if "limit" in str(e) else "NOT_PDF", str(e))
    try:
        pngs = render.remote(pdf)
    except Exception as e:
        raise PipelineError("TOO_MANY_PAGES" if "limit" in str(e) else "NOT_PDF", str(e))
    t0 = time.time()
    if job:
        progress[job] = {"pages": len(pngs), "done": 0}
    xmls: list[str] = []
    try:
        for x in read_page.map(pngs):
            xmls.append(x)
            if job:
                progress[job] = {"pages": len(pngs), "done": len(xmls)}
    except Exception as e:
        raise PipelineError("OMR_FAILED", f"Could not read the score: {str(e)[:300]}", True)
    return {
        "pages": [{"page": i + 1, "musicxml": x} for i, x in enumerate(xmls)],
        "seconds": round(time.time() - t0, 1),
    }


@app.function(image=image, timeout=900)
def pipeline(pdf: bytes, job: str) -> dict:
    """Server-side job: returns the result, or an error envelope instead of raising."""
    try:
        return run_pipeline(pdf, job)
    except PipelineError as e:
        return envelope(e.code, e.message, e.retryable)


class PipelineError(Exception):
    def __init__(self, code: str, message: str, retryable: bool = False):
        super().__init__(message)
        self.code, self.message, self.retryable = code, message, retryable


@app.function(image=image, timeout=900)
@modal.asgi_app()
def web():
    from fastapi import FastAPI, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import JSONResponse

    api = FastAPI()
    api.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @api.post("/")
    async def submit(request: Request):
        """Accept a PDF (raw body or multipart field "file") and start a job. Poll GET /jobs/{id}."""
        import uuid

        from pages import validate_upload

        ctype = request.headers.get("content-type", "")
        if ctype.startswith("multipart/form-data"):
            form = await request.form()
            f = form.get("file")
            data = await f.read() if f is not None and hasattr(f, "read") else b""
        else:
            data = await request.body()
        try:
            validate_upload(data)
        except ValueError as e:
            code = "TOO_LARGE" if "limit" in str(e) else "NOT_PDF"
            return JSONResponse(envelope(code, str(e)), status_code=ERRORS[code])
        job = uuid.uuid4().hex
        await progress.put.aio(job, {"pages": None, "done": 0})  # before spawn, so the job never overwrites newer progress
        call = await pipeline.spawn.aio(data, job)
        await progress.put.aio(job + ":call", call.object_id)
        return JSONResponse({"job": job, "status": "running"}, status_code=202)

    @api.get("/jobs/{job}")
    async def status(job: str):
        """Return {"status": "running", "pages", "done"} or {"status": "done", ...result} or an error envelope."""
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
            return JSONResponse(envelope("OMR_FAILED", f"Could not read the score: {str(e)[:300]}", True), status_code=502)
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
