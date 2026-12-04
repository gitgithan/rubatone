# PDF preview and line selection: Tasks

Requirements: `requirements.md`. Design: `design.md`. Each task names the requirement it serves and the directory it owns, so parallel tasks do not edit the same files. A task is done only when its tests pass. Tests are written with the task, not after (steering `testing`). Heavy runs (PV9) go on Modal, not the laptop (steering `parallel-work`).

## Already in the repo (found by reading; re-run the suites before relying on them)
- [x] Preview and drag selection, whole-page and whole-PDF buttons. `src/ui/upload/PdfPicker.tsx` (R12.1, R12.2, R12.9.1, R12.9.2)
- [x] Pure band helpers with two properties. `src/core/crop`, `tests/core/crop.test.ts` (R12.2.1 to .4)
- [x] `POST /images`, `validate_images`, three error codes, shared caps. `services/omr/app.py`, `services/omr/pages.py`, `services/omr/test_pages.py` (R12.4.2 to .4, .6, .7, R12.5.1, R12.6.1)
- [x] Client `submitImages` and error codes. `src/io/omr.ts`, `src/core/contracts.ts`

## Wave A: service (one worktree, owns `services/omr`)
- [ ] PV1 Per-image byte cap and `details`. Add `MAX_IMAGE_BYTES`, `UploadError.details`, tests for the caps and for `details.image`. (R12.4.5)
- [ ] PV2 `join_in_order` and its property test. (R12.6.2)
- [ ] PV3 `IMAGE_UNREADABLE`: `UnreadableImage`, `ERRORS`, `UPLOAD_ERRORS`, and the client `ERROR_CODES` in `src/core/contracts.ts`, in one task so the code lists agree. Test: `test_every_error_code_has_a_status` and a client test that every service code is known. This task edits one file in `src/core`; do it before Wave B starts. (R12.4.8, R12.7.3)
- [ ] PV4 `read_all` with `spawn` per image, per-image `states` in `progress`, `GET /jobs/{id}` returns `states`. Fake `read_page` and `progress` tests: one call per image, no container on a rejected request, counters unchanged on rejection and changed on acceptance, `RATE_LIMITED` at the caps, a failing image gives `IMAGE_UNREADABLE` with its index. File: `services/omr/test_pipeline_images.py`. (R12.4.1, R12.4.9, R12.5, R12.6.1, R12.6.2, R12.7)
- [ ] PV4b Static test: no `print` or log call in `app.py` formats image bytes, file name or form data. (R12.10.3)

## Wave B: client core (owns `src/core/crop`, `src/core/omrReply.ts`, `tests/core`)
- [ ] PV5 `addBand`, `nudgeBand`, `defaultBand`, `planCrops`, `describeBand`, with properties: at most 12 boxes; any nudge sequence keeps box invariants; planned crops are in box order and at least 120 px high (or reported); the huge-page dpi case. (R12.2.5, R12.3.1, R12.3.2, R12.8.3)
- [ ] PV5b Constants parity test against `services/omr/pages.py`. `tests/core/crop-parity.test.ts` (R12.4.8, parity row)
- [ ] PV6 `omrReply`: optional `states`, drops unknown values; `IMAGE_UNREADABLE` carries `details.image`. Tests: reply with and without `states` both parse. (R12.7.1, R12.7.3)

## Wave C: UI (owns `src/ui/upload`, `tests/ui`; starts after Wave B merges)
- [ ] PV7 Keyboard path, default box per page, live region, text list of boxes, one render per page in `cropBands` (uses `planCrops`). Behavioral tests with pdf.js faked: keyboard-only flow, no `fetch` while previewing, 13th box refused, non-PDF shows the fallback. Adds `jsdom` and Testing Library as dev dependencies if absent. (R12.1, R12.2.5 to .7, R12.3, R12.8, R12.9)
- [ ] PV7b Progress rows per image and overall count, failure names the box, retry and whole-PDF offered. Tests with a scripted `pollJob`. (R12.7, R12.9.3)
- [ ] PV7c Privacy notice in both variants; test that its text names what is sent. (R12.10.1, R12.10.2)

## Wave D: evidence (Modal, then a real browser)
- [ ] PV8 Mid-piece crop check: run three real line crops of the example PDFs through the deployed service; record whether MusicXML keeps clef, key and time signature. Decide the R12.6.4 rule from the result; add the fixture and test to `tests/core/score.test.ts`. Note the finding in `lessons-learned.md` if it surprises us.
- [ ] PV9 Benchmark: one full page versus 1, 3 and 12 line crops of the same pages on Modal (cold and warm), `nohup timeout ... modal run` with a log, record median seconds. Only after this may the README or the video state a speed-up. Also record the largest PNG size seen, to confirm or change the 5 MB cap, and whether 12 parallel containers start at once.
- [ ] PV10 Manual walk-through in a browser with the user: mouse flow, keyboard-only flow, a screen reader pass on the picker if one is available, the error paths (rate limit, bad file), the privacy line. Capture screenshots under `docs/showcase/pdf-preview/`.
- [ ] PV11 Handoff Report (skill `wave-handoff`): built, test steps, surprises, decisions, lesson attribution, wave time from the timelog, talking points for the video.

## Order and dependencies
PV3 first (shared code list). Then Wave A and Wave B in parallel (they own different directories). Wave C after B. Wave D after A and C. Cut order if time runs short: PV7b progress detail beyond the overall count, then PV4b, then PV10's screen-reader pass. Do not cut PV1, PV2, PV5, PV9: they guard the stated properties and the claim in the demo.

## Lesson rules that apply (from `lessons-learned.md`)
- L-12: after changing a FastAPI handler, test it once with a real request, not only the pure helpers.
- L-17: reproduce a reported gap with a hand-built example before the fix.
- L-11: poll with short waits; do not hold one long call.
- L-08: benchmark more than one input before judging.
