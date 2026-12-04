# Rubatone: Design (draft 1)

Evidence from the derisk spikes (Modal and a 2-core Codespace): the homr reader returns the right pitches for 92 to 100 percent of notes on seven public-domain pieces from easy to advanced, including a damaged copy. Rhythm is the weak spot, so the bar-length check is a core feature. One page takes about 15 to 40 seconds on CPU and up to 1.4 GB of memory.

## Architecture
```
Browser (Vite + React + TypeScript)           OMR service (Python, FastAPI)
  core/   pure logic, no I/O                    POST /omr  (PDF) -> job
  ui/     score view, game, report              homr + Audiveris per line, best kept
  io/     fetch, audio, keyboard adapters       runs on Modal (scale to zero)
  public/examples/*.musicxml (precomputed)      same code can run on a VM
```
- **Hosting:** static site on Cloudflare Pages. Example pieces are precomputed MusicXML, so the main demo never waits on a server. Only user uploads call the OMR service.
- **Why precompute:** judges may not test the app, and a slow or sleeping backend must not break the demo.

## Pure core (`src/core/`), each with property tests
| Module | Responsibility | Requirement |
|---|---|---|
| `score` | Score model and MusicXML to Score parser | R1.1 |
| `bars` | Check each bar against the time signature, repair when one fix is clear, else flag | R1.2 |
| `layers` | Build layers 1 to 4 from a Score | R2 |
| `fingering` | Viterbi search for finger numbers per hand and hand size, plus difficulty flags | R4 |
| `judge` | Compare timed key presses and holds with the Score, shared-Space thumb rule, per-bar stats | R5.1, R5.4, R6 |
| `rollover` | Track held key sets, keep the largest sets, check pinned sets | R5.6 |
| `report` | Turn stats into at most three suggestions mapped to marking areas | R6 |

## Key designs
- **Score model:** notes carry hand, pitch (MIDI), start and length in quarter notes, bar number, and optional finger. All times are exact fractions of a quarter note, so triplets stay exact.
- **Bar repair:** a pure function that tries single-note length changes and rest insertion, and accepts a fix only if exactly one candidate makes the bar add up. Otherwise the bar is marked `needs-review`.
- **Layers:**
  1. Melody (top note of the right hand, bass note on beat one of the left).
  2. Melody plus bass line.
  3. Chords reduced to at most three notes per hand.
  4. Full score.

  Each layer's notes are a subset of the next layer's, except rhythm-preserving merges that are listed in the layer output.
- **Fingering:** states are (note, finger). Cost terms: stretch beyond the hand's comfortable span (small, medium, large spans in semitones), finger crossing, thumb on a black key, repeating a finger on a changing pitch, and large hand shifts. Chords take ascending fingers for the right hand and descending for the left. Output includes `flags` for passages above a difficulty threshold.
- **Keyboard game:** left hand `A S D F` (fingers 5 to 2), right hand `J K L ;` (fingers 2 to 5), `Space` for both thumbs: nine keys, home row plus space bar. Use `event.code` so the mapping is layout-independent. Lanes are fingers, so the fingering is the game. Keys are timed with `event.timeStamp` against the audio clock.
  - Holding: a note is judged on its press time and on whether the key is held for the note's length.
  - Shared thumb: `judge` treats a thumb note as pressed on time when Space is already down at the note's start (for example, the other thumb is holding). It then judges only the release. This limitation is documented in the app and README.
  - A chord that the keyboard cannot register becomes one lane.
- **Hand-size check (R4.7):** `src/core/handsize` (pure): `pxPerMm(cardPx)` = cardPx / 85.6; key geometry for C to E above (white 23.5 mm, black 13.7 mm wide, about 60 percent of the white key's length); `sizeFromReach(semitones)` returning small, medium or large. `src/ui/handsize`: calibration slider with a card outline, then the real-size keyboard with octave, ninth and tenth markers. The scale goes to `localStorage`. Properties: the octave spans 7 white keys at any scale; drawn width in mm stays the same at any calibration; `sizeFromReach` never decreases as reach grows.
- **Keyboard check (R5.6):** a screen built from `spikes/key-rollover/keyboard.html`: the full keyboard, live held keys, the largest set held together, and pinned sets. It opens with the nine game keys pinned. Pure logic (set tracking, subset pruning) goes in `src/core/rollover` with property tests; the screen goes in `src/ui/keycheck`.
- **Playback:** Tone.js with a simple synth first, sampled piano if time allows. Tempo is adjustable.
- **Score view:** OpenSheetMusicDisplay renders MusicXML and provides a cursor for highlighting.

## Testing plan (property-based with fast-check, unit tests with vitest)
- `score`: parsing then serializing keeps the notes (round trip). Arbitrary input never crashes.
- `bars`: a repaired bar always adds up to the time signature. Bars that already add up are unchanged (idempotence).
- `layers`: each layer is a subset of the next, bar lengths are unchanged, and layer 4 equals the input.
- `fingering`: every note gets a finger from 1 to 5. No two notes of a chord share a finger. A larger hand never has a higher total cost for the same notes. The same input gives the same output.
- `judge`: a perfect run scores 100. The score never rises when any press gets further from its target. A thumb note with Space already held is never judged missed.
- `rollover`: recorded sets never contain one another; the largest-ever count never decreases; a pinned set is reported complete exactly when all its keys are down.

## Privacy and licensing
Uploaded scores are processed to MusicXML and not stored beyond the job. Example pieces carry source and license in `public/examples/ATTRIBUTION.md`.

## Open design questions
- ABRSM marking wording (verify before showing).
- How much of the correction screen fits in the time left (minimum: choose a bar, edit pitch and duration).

## As built (wave 2b) and open gaps
- Score view: sheet music (OpenSheetMusicDisplay, from `core/notation`) above an SVG piano roll, both always visible. Masked notes are grey, layer additions or hand-size changes are orange (one highlight at a time), and a selected note's bar is shaded on both views.
- Fingering: computed once on the full score (`core/transfer`) with a span table per finger pair scaled by hand size. Five-finger windows are searched as one unit.
- Playback: Salamander Grand Piano samples through Web Audio (`src/io/audio.ts`), scheduled just ahead of the playhead, so layer and hand changes apply while listening. The game times presses with `performance.now()` and `event.timeStamp`.
- PDF input: pdf.js preview in the browser. The user selects whole lines, and each line is read in its own Modal container (`POST /images`, see `.kiro/specs/pdf-preview/`).
- Practice screen: settings in a left panel with Listen and Play pinned at the top; the music fills the right side.
- Report areas are plain (notes, rhythm, steadiness, holding, fingering). ABRSM wording is not shown until verified (R6.2 open).
- Not built yet: bar correction screen (R1.3), offer to recompute fingering after repeated errors (R4.5, the report suggests it in text only), recording transcription (R7).

## As built (wave 3)
- **Sheet-music guard (R13).** `src/core/staves` and `services/omr/pages.py` count five-line staves from the darkness of each pixel row, after trying tilts up to 1°. The browser checks before upload; the reader checks before homr and treats homr's "no noteheads" as not music; `keep_readings` decides what a job returns. Shared cases: `tests/fixtures/staves-cases.json`.
- **Saved scores (R14).** `src/core/library.ts` (key = SHA-256 of the PDF bytes plus the selection; validation) and `src/io/library.ts` (IndexedDB). The raw MusicXML pages are stored and re-parsed on open, so later parser fixes apply.
- **Playback (R15).** The Listen scheduler is a musical clock: it reads the layer, hands and tempo each frame through refs, schedules 0.25 s ahead, and reschedules queued notes when the tempo changes. Clicks map to ticks (roll: x position; sheet: OSMD measure boxes, snapped to the nearest note start).
- **Export (R16).** `exportXML` in `src/core/notation` writes only the practised notes with fingering and a title; printing draws it in a portal under `<body>` and prints only that.
- **Look.** Dark theme with the score on ivory paper; Space Grotesk and JetBrains Mono bundled; left hand cyan and right hand coral throughout.
