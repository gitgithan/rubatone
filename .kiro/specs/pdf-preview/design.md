# PDF preview and line selection: Design

Requirements: `requirements.md` (R12.1 to R12.11). Parent: `.kiro/specs/rubatone-core/design.md`.

## Current state (read from the repo; tests not re-run for this spec)
Already present:
- `src/core/crop/index.ts`: `Band`, `READ_DPI`, `MIN_BAND_PX`, `MAX_BANDS`, `minBandFraction`, `bandFromDrag`, `normalizeBands`.
- `src/ui/upload/PdfPicker.tsx`: pdf.js thumbnails (pdfjs-dist 6.5), page view, drag selection, "Select whole page", "Read the whole PDF (slower)", remove and clear buttons. `cropBands` renders each box at 300 dpi.
- `src/io/omr.ts`: `submitImages` (multipart field `image`), `pollJob`.
- `services/omr/pages.py`: `validate_images`, `png_size`, `NotPng`, `TooManyImages`, `ImageTooSmall`, constants.
- `services/omr/app.py`: `POST /images`, `pipeline_images`, `read_all` (one container per image through `read_page.map`), shared `start()` with the daily caps.
- Error codes `NOT_PNG`, `TOO_MANY_IMAGES`, `IMAGE_TOO_SMALL` in both `app.py ERRORS` and `src/core/contracts.ts`.
- Tests: `tests/core/crop.test.ts` (two properties), `services/omr/test_pages.py` (non-PNG, size, count, empty).

Gaps this spec closes: per-image byte cap; per-image progress; `IMAGE_UNREADABLE`; keyboard path and default box; privacy notice; render each page once per page; tests for order, no container on rejection, rate-limit accounting, constants parity, UI behavior; measurement of the actual speed-up.

## Flow
```
Browser                                              Service (Modal)
PDF file ──pdf.js──> thumbnails (nothing sent)
user: pick page, drag / keyboard boxes
  normalizeBands -> planCrops -> render page once at 300 dpi -> crop -> PNG[]
  POST /images (multipart "image" x n, in box order) ──> validate_images (header only, before any container)
                                                          start(): daily caps -> spawn pipeline_images -> {job}
  poll GET /jobs/{id}  <── {status, pages, done, states[]}   read_page.spawn per image (parallel containers)
  status done: pages[i].musicxml in box order  <──        join_in_order
  parseMusicXML each -> concatScores -> repairBars -> Bars control
```
One reply shape for both entry points: `{"status":"done","pages":[{"page":i,"musicxml":...}],"seconds":s}`. For `/images`, `page` means the 1-based line number, not a PDF page. Clients already ignore unknown fields (`parseJobReply`), so `states` is additive.

## Pure core: `src/core/crop` (add)
- `addBand(bands, band): Band[]`: normalize, then refuse beyond `MAX_BANDS` (returns the input unchanged and the caller shows the message). Property: never more than 12.
- `nudgeBand(band, edge, delta, minFrac, neighbours): Band`: moves one edge, clamps to 0..1, keeps `bottom - top >= minFrac`, and stops at neighbours so no overlap. Property: any key sequence keeps the invariants.
- `defaultBand(page): Band` = `{page, top: 0, bottom: 1}`.
- `planCrops(bands, pageSizesPt, readDpi, maxPixels): CropRect[] | {tooSmall: number}`: pure arithmetic that `cropBands` uses; one rectangle per box, in box order, each rendered at `min(readDpi, dpi that fits maxPixels)`. Returns the 1-based index of a box that would fall below 120 px (can happen only when the dpi was lowered). This is the piece that makes "a crop is never smaller than MIN height" testable without a canvas.
- `describeBand(band, n): string`: text for lists and the live region ("Box 2 on page 3, 40 to 65 percent").
- `cropBands` in the UI renders each page once into a canvas and crops every box of that page from it (today it re-renders the page per box).

The constants stay in TypeScript and Python. A static parity test reads `pages.py` and compares, so a change on one side fails the test (cross-module drift is the class of bug in lessons L-12 and L-18).

## Service: `services/omr`
### `pages.py` (pure, no Modal)
- Add `MAX_IMAGE_BYTES = 5_000_000` and check `len(data)` per image in `validate_images` (`TooLarge`, message names the image; `UploadError` gains optional `details: dict`, used for `{"image": n}`). Total cap stays `MAX_BYTES`.
- Add `UnreadableImage(UploadError)` with code `IMAGE_UNREADABLE`, and add it to `UPLOAD_ERRORS`.
- Add `join_in_order(results: Iterable[tuple[int, str]], n: int) -> list[str]`: places each `(index, xml)` at its index, raises if an index is missing or repeated. Pure, so the order property is testable without Modal.
- `png_size` already checks signature and `IHDR`; it does not decode the body. A PNG with a valid header and a broken body reaches a container and fails there as `IMAGE_UNREADABLE`. That is acceptable: validation at the edge is cheap and total; decoding belongs to the worker.

### `app.py`
- `ERRORS` gains `"IMAGE_UNREADABLE": 422`. `envelope()` keeps its signature; `details` carries `{"image": n}`.
- `read_all` changes from `read_page.map(pngs)` to `calls = [read_page.spawn(p) for p in pngs]`, then polls each call with `get(timeout=...)` in a loop. This keeps request order by construction (index = list position), gives per-image state, and lets one failure name its image. The per-image state list is written to `progress[job]` as `{"pages": n, "done": k, "states": ["done","reading",...]}`.
  Why not `map(order_outputs=False)`: it returns no index, so order would have to be rebuilt from payloads.
  Modal API fields used: `Function.spawn`, `FunctionCall.get(timeout=)`, `FunctionCall.object_id`. All three are already used in this file; nothing new is assumed.
- `states` is `waiting | reading | done | failed`. Modal gives no "started" signal per call, so `reading` means "spawned and not finished" (UNVERIFIED that finer states are available; do not promise them).
- `GET /jobs/{id}` returns `states` while running when present. Existing consumers ignore it.
- `submit_images`: unchanged order of checks (content length, content type, parse, `validate_images`, then `start()`), so a rejected request never reaches `start()` and never touches the counters (R12.4.9). Add: refuse more than `MAX_IMAGES + 1` form parts before reading bodies (the body is capped by content length already).
- Logging: server logs print exception text only (existing `print(f"read_page failed: {e!r}")`); never the image bytes or file name (R12.10.3).

## Client
### `src/core/omrReply.ts`
`OmrStatus.running` gains optional `states: ("waiting"|"reading"|"done"|"failed")[]`; any other value is dropped, not trusted. `parseEnvelope` already maps unknown codes to `BAD_REPLY`; add `IMAGE_UNREADABLE` to `ERROR_CODES`.

### `src/ui/upload/PdfPicker.tsx` (and a small `Progress` component)
- Thumbnails: `role="listbox"` already. Add roving tabindex and arrow-key handling; Enter or Space selects; if the page has no box, add `defaultBand(page)` and announce it.
- Boxes: each is `role="group"` with a label from `describeBand`; focusable; arrow keys call `nudgeBand`; Delete removes; Enter adds a box below.
- One polite `aria-live` region receives `describeBand` messages and progress text.
- Text list of boxes under the page (not colour only).
- Privacy line next to the Read buttons, with two variants (selection, whole PDF).
- Read button label shows the count; the picker disables itself while preparing images.
- Progress: a list of rows "Line 1 (page 1) done", ..., plus "2 of 5 lines read, 38 s".
- On `IMAGE_UNREADABLE`, highlight the named box and offer "Retry" and "Read the whole PDF".

## Time signature across lines (R12.6.4, risk)
homr prints a time signature only where the page shows one. A line from the middle of a piece may produce MusicXML without one, and the bar check needs a bar length. The design: after parsing, if a line's score has no explicit time signature, the client copies the nearest earlier line's. Whether homr omits it, or guesses one, is UNVERIFIED. Task PV8 first runs three real mid-piece crops through Modal and records what comes back, then picks the rule from that evidence.

## Rate limits
`POST /images` and `POST /` both call `start()`, so they share `day:<date>` and `ip:<date>:<ip>`. One job is one count. Rejected requests return before `start()`.

## Privacy
Selecting is local. Only line images (or the whole PDF, if chosen) are sent. The job entry and call id are popped when the result is first read (existing behavior in `GET /jobs/{id}`). The notice states exactly this; it must not claim deletion of Modal's own logs.

## Error envelope and codes (steering `contracts`)
| Code | HTTP | Retryable | New | Raised by |
|---|---|---|---|---|
| `NOT_PNG` | 400 | no | no | `validate_images`, wrong content type |
| `TOO_MANY_IMAGES` | 422 | no | no | `validate_images` |
| `IMAGE_TOO_SMALL` | 422 | no | no | `validate_images` |
| `TOO_LARGE` | 413 | no | no | total or per-image bytes, content length |
| `PAGE_TOO_LARGE` | 422 | no | no | pixel count |
| `RATE_LIMITED` | 429 | yes | no | `start()` |
| `IMAGE_UNREADABLE` | 422 | yes | **yes** | `read_all` when a container fails; `details.image` |
| `OMR_FAILED` | 502 | yes | no | whole-job failure not tied to one image |

The new code is added in `app.py ERRORS`, `pages.py UPLOAD_ERRORS`, and `src/core/contracts.ts ERROR_CODES` in one task (PV3), because `test_every_error_code_has_a_status` and the client list must agree.

## Properties (stated in test comments)
1. Image validation never accepts a non-PNG (exists).
2. Order of results equals order of boxes, for any completion order (new: `join_in_order`, and `planCrops` order).
3. A crop is never smaller than the minimum height for one staff: bands (exists), planned crops (new), validator (exists).
4. Normalizing is idempotent and keeps order (exists).
5. No sequence of keyboard nudges breaks the box invariants (new).
6. A rejected request does not move the day counters (new, fake `progress`).
7. TS and Python size constants are equal (new).

## Risks
- Unmeasured speed-up. Mitigation: PV9 benchmark before any claim; the feature is still useful for reading less and for fault isolation.
- A line image without the page's time signature (above).
- Modal cold start of up to 12 containers at once could hit workspace concurrency limits (UNVERIFIED which limit applies); `RATE_LIMITED` does not cover it. Mitigation: PV9 runs 12 images once.
- pdf.js worker bundle size in the Vite build; check the built `dist` size.
- Test environment for the UI: if `jsdom` and Testing Library are not installed, PV7 adds them as dev dependencies.
