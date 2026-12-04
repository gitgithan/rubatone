# PDF preview and line selection: Requirements

Feature of Rubatone (parent spec: `.kiro/specs/rubatone-core`, requirement R12, which refines R1.1 and R1.4).

## Problem
"PDF upload is too slow." Reading one page takes about 30 s of homr plus about 10 s of container cold start. `services/omr/app.py` already reads pages in parallel (`read_page.map`, one Modal container per page), so adding containers does not help: the time of one read is the time of the largest page. The learner usually wants one passage, not eight pages. If the learner picks the lines of music they want, the service reads less, and a bad scan elsewhere in the PDF cannot fail the job.

Status of the speed-up: the wall-clock gain of reading a line instead of a page is **not measured yet** (UNVERIFIED). The benchmark task in `tasks.md` (PV9) records it before the number is claimed anywhere (README, video).

## Users
Learners who upload a multi-page PDF but want to practise one section. Keyboard-only users and screen-reader users are included.

## Glossary
- **System (line of music):** one row of staves read together (for a piano, the treble and bass staves of one row). Selecting a whole system keeps its clef and key signature; a crop that starts mid-line loses them.
- **Box:** a horizontal band across the full width of one page, stored as fractions of the page height (`Band` in `src/core/crop`).
- **Line image:** one box rendered at 300 dpi to a PNG.
- **Service:** `services/omr` on Modal.
- **Error envelope:** `{ "error": { "code", "message", "details", "retryable" } }` (steering `contracts`).

## Requirements (EARS)

### R12.1 Preview
1. When the user chooses a PDF, the system shall render a thumbnail of each of the first 8 pages in the browser with pdf.js, without sending the file to any server.
2. When the PDF has more than 8 pages, the system shall say that only the first 8 are shown.
3. If the browser cannot open the file as a PDF, then the system shall say so and offer "Read the whole PDF" (R12.9) and the bundled examples (R1.4).
4. When the user selects a page, the system shall show that page at reading size.

### R12.2 Selecting lines
1. When the user drags vertically across a page, the system shall add a box covering the full page width between the drag start and end, in either drag direction.
2. The system shall keep every box on the page and no shorter than one staff at 300 dpi (120 px, `MIN_BAND_PX`), growing a short drag symmetrically to that minimum.
3. When boxes on the same page overlap or touch, the system shall merge them into one box.
4. The system shall order boxes by page, then top to bottom, and number them in that order on screen.
5. While 12 boxes exist, the system shall refuse a 13th and say that 12 is the limit.
6. The system shall tell the user, next to the picker, to select whole lines (clef to end of line), not single bars, and that the Bars control narrows to bars afterwards.
7. The user shall be able to remove one box, or clear all boxes of the current page.

### R12.3 Rendering the selection
1. When the user starts reading, the system shall render each box in the browser at 300 dpi to a PNG and send the PNGs in box order.
2. If a page would exceed 40 000 000 pixels at 300 dpi, then the system shall lower the render dpi for that page until it fits, and shall not send an image below the service minimum; in that case it shall say the page is too large to select from and offer R12.9.
3. If rendering fails, then the system shall say so and keep the selection so the user can retry.

### R12.4 Validation at the service edge (`POST /images`)
1. When the service receives a request, the service shall check every image before any container starts, and shall start no container if any check fails.
2. The service shall accept an image only if it begins with the PNG signature `89 50 4E 47 0D 0A 1A 0A` followed by an `IHDR` chunk, and otherwise reject the request with `NOT_PNG` (HTTP 400).
3. If no image is sent, or the body is not `multipart/form-data` with field `image`, then the service shall reject it with `NOT_PNG`.
4. If more than 12 images are sent, then the service shall reject the request with `TOO_MANY_IMAGES` (422).
5. If the images together exceed 15 MB, or one image exceeds 5 MB (new, `MAX_IMAGE_BYTES`), or the declared `Content-Length` exceeds 15 MB plus 64 KB or is missing, then the service shall reject the request with `TOO_LARGE` (413), naming the image number in `details.image` when one image is the cause.
6. If an image has more than 40 000 000 pixels, then the service shall reject the request with `PAGE_TOO_LARGE` (422).
7. If an image is shorter than 120 px or narrower than 300 px, then the service shall reject the request with `IMAGE_TOO_SMALL` (422).
8. Every rejection shall use the error envelope and an existing stable code from `src/core/contracts.ts`; the codes shall match the table in `services/omr/app.py` (`ERRORS`) and the list `ERROR_CODES` on the client.
9. A request rejected by R12.4 shall not count against the daily caps of R12.5.

### R12.5 Rate limits
1. The service shall count a `POST /images` job against the same daily counters as `POST /` (whole service: 200 jobs per day; 20 jobs per client IP per day).
2. If a cap is reached, then the service shall reply with `RATE_LIMITED` (429, `retryable: true`) and the client shall offer the bundled examples.

### R12.6 Parallel reading and order
1. When a request passes validation, the service shall read each image in its own container, at the same time.
2. The service shall return results in the order of the images in the request, whatever order the containers finish in.
3. When the results arrive, the client shall join them in that order with `concatScores`, so bar numbers run on from one line to the next.
4. If a later line has no time signature, then the system shall use the time signature of the nearest earlier line, so bar checking (R1.2) still has a length to check against. (Open for verification against real homr output; see design, risks.)

### R12.7 Progress
1. While reading, the system shall show, for each image, one of: waiting, reading, done, failed, in box order and with its page and box number.
2. While reading, the system shall also show the overall count ("2 of 5 lines read") and the elapsed time.
3. If an image fails, then the service shall return the error envelope `IMAGE_UNREADABLE` (new code, 422, `retryable: true`) with `details.image` set to its 1-based position, and the system shall tell the user which box failed and keep the selection.

### R12.8 Accessibility
1. The page thumbnails shall be reachable by keyboard, one tab stop for the list, arrow keys to move between pages, Enter or Space to select a page.
2. When a page is selected by keyboard and it has no box, the system shall add one default box covering the whole page height and announce it.
3. When a box has focus, the user shall be able to move its top and bottom edges with the arrow keys (1 percent of page height; Shift for 5 percent), delete it with Delete, and add a box below it with Enter, with the minimum height of R12.2.2 and no overlap (R12.2.3) kept.
4. The system shall announce, through a polite live region, each box added, moved, or removed ("Box 2 on page 3, from 40 to 65 percent of the page height") and each progress change of R12.7.
5. Every selection shall also be listed as text (page, box number, percent range); colour shall not be the only cue.
6. Focus shall stay inside the picker until the user cancels or starts reading.

### R12.9 Fallback: read the whole page or the whole PDF
1. The system shall always offer "Read the whole PDF (slower)", which sends the file to `POST /` as before.
2. The system shall offer "Select whole page N", which adds one box covering the page height.
3. If a selection read fails with a retryable code, then the system shall offer to retry the same boxes and to read the whole PDF.

### R12.10 Privacy
1. Before sending, the system shall state, next to the Read button: which part leaves the device (only the selected parts as images, or the whole file for "Read the whole PDF"), that it goes to the Rubatone score-reading service on Modal, and that it is not kept after the job (parent spec R8.1, design "Privacy").
2. The system shall not send anything while the user is only previewing and selecting.
3. The service shall not log image content or the file name.

### R12.11 Quality bar
1. The three bundled examples and the Bars control (R1) shall work unchanged.
2. A selection read shall produce a Score of the same type as a whole-PDF read.

## Requirement to test map

Test files marked **exists** were found in the repo when this spec was written (read, not re-run). **new** files are tasks in `tasks.md`. Property statements are in the test comments, per steering `testing`.

| Req | Test | File | Kind | State |
|---|---|---|---|---|
| R12.1.1 to .4 | Thumbnails for up to 8 pages; page cap message; non-PDF offers fallback | `tests/ui/pdfpicker.test.tsx` (pdf.js faked) | behavioral | new |
| R12.2.1, .2 | Property: a band from any drag lies on the page and is never shorter than one staff at 300 dpi | `tests/core/crop.test.ts` | PBT | exists |
| R12.2.3, .4 | Property: normalizing gives reading order, no overlap, covers every selected point, idempotent | `tests/core/crop.test.ts` | PBT | exists |
| R12.2.5 | Property: adding boxes never leaves more than 12 | `tests/core/crop.test.ts` (`addBand`) | PBT | new |
| R12.2.7 | Removing one box keeps the others in order | `tests/core/crop.test.ts` | example | new |
| R12.3.1 | Property: the crop plan has one rectangle per box, in box order, each at least 120 px high | `tests/core/crop.test.ts` (`planCrops`) | PBT | new |
| R12.3.2 | A huge page lowers dpi, and a plan below 120 px is reported as too small | `tests/core/crop.test.ts` | example + PBT | new |
| R12.4.1 | No container starts when validation fails (fake `read_page`) | `services/omr/test_pipeline_images.py` | behavioral | new |
| R12.4.2 | Property: input that is not a PNG is never accepted | `services/omr/test_pages.py` | PBT | exists |
| R12.4.3 | Empty list and wrong content type give `NOT_PNG` | `services/omr/test_pages.py` | example | exists (empty list); content type new |
| R12.4.4 | 12 images pass, 13 give `TOO_MANY_IMAGES` | `services/omr/test_pages.py` | example | exists |
| R12.4.5 | Per-image and total byte caps; `details.image` | `services/omr/test_pages.py` | example + PBT | new |
| R12.4.6, .7 | Property: size reads back exactly; small crops give `IMAGE_TOO_SMALL`, others pass | `services/omr/test_pages.py` | PBT | exists |
| R12.4.8 | Every `UPLOAD_ERRORS` code and every code used by `envelope(...)` has an HTTP status; client `ERROR_CODES` contains every service code | `services/omr/test_app_static.py`, `tests/core/contracts.test.ts` | static | exists (service side); client side new |
| R12.4.9, R12.5 | A rejected request does not change the day counters; an accepted one does; the caps give `RATE_LIMITED` | `services/omr/test_pipeline_images.py` (fake `progress`) | behavioral | new |
| R12.6.1 | Each image goes to its own `read_page` call (fake counts calls) | `services/omr/test_pipeline_images.py` | behavioral | new |
| R12.6.2 | Property: for any completion order, results equal the box order | `services/omr/test_pipeline_images.py` (`join_in_order`) | PBT | new |
| R12.6.3 | Property: joined bar count is the sum, order kept | `tests/core/score.test.ts` | PBT | exists |
| R12.6.4 | A later line without a time signature gets the earlier one | `tests/core/score.test.ts` with a homr fixture | example | new |
| R12.7.1, .2 | Status reply with `states` renders per-image rows; a reply without `states` still renders (unknown fields tolerated) | `tests/core/omrReply.test.ts` | example + PBT | new |
| R12.7.3 | `IMAGE_UNREADABLE` carries `details.image`; the UI names the box | `tests/core/omrReply.test.ts`, `tests/ui/pdfpicker.test.tsx` | example | new |
| R12.8.1 to .6 | Keyboard-only flow: arrows between pages, Enter adds default box, arrow keys resize, Delete removes, live region text | `tests/ui/pdfpicker.test.tsx` | behavioral | new |
| R12.8.3 | Property: any sequence of key nudges keeps a box on the page, at least the minimum height, and not overlapping | `tests/core/crop.test.ts` (`nudgeBand`) | PBT | new |
| R12.9.1, .3 | The fallback button calls the whole-PDF path; a retryable failure shows both options | `tests/ui/pdfpicker.test.tsx` | behavioral | new |
| R12.10.1, .2 | The notice names what is sent; no `fetch` while previewing | `tests/ui/pdfpicker.test.tsx` | behavioral | new |
| R12.10.3 | The service source has no `print` of image data or file name | `services/omr/test_app_static.py` | static | new |
| R12.11.1 | `npm test` and `pytest services/omr` pass with the feature present | CI | regression | exists |
| Constants parity | `MIN_BAND_PX`, `MAX_BANDS`, `READ_DPI`, `MAX_PIXELS` in `src/core/crop` equal `MIN_IMAGE_HEIGHT`, `MAX_IMAGES`, 300 dpi, `MAX_PIXELS` in `pages.py` | `tests/core/crop-parity.test.ts` | static | new |

## Out of scope
Automatic detection of systems or bar lines, boxes narrower than the page, rotating skewed scans, a page limit above 8, and a Pro-style per-image paid tier.

## Decisions needed from the user
1. Rate-limit weight: keep one job as one count (matches current code; at most 20 jobs x 12 images = 240 containers per IP per day against 160 for PDFs), or count each image. Default in this spec: one count per job.
2. Per-image size cap of 5 MB: a 300 dpi A4 line image is usually far smaller, but this number is a guess until PV9 measures real crops.
