<!-- Kiro `contract-auditor` agent, T22 review of wave 2, run with kiro-cli. Saved verbatim from its report. -->

# T22 review of Rubatone wave 2

I reviewed by reading files only. The shell call was denied, so I did not run `vitest`, `tsc` or git. Line numbers are approximate because the reader showed no line numbers.

Not read: `src/core/{fingering,layers,score,bars}`, `services/omr`, and the CSS. The wave 2 diff was not available, so I audited the current tree.

## Checks you asked for

- **Pure core has no I/O.** Passed. A grep of `src/**` for `fetch`, `localStorage`, `window.`, `document.`, `Date.now`, `Math.random` and `performance.now` finds them only in `src/io`, `src/ui` and `ui/app/settings.ts`. The core modules take times as plain numbers.
- **Validation at the edge.**
  - `parseSettings` and `parseEnvelope` are hand-written validators and are fine.
  - `zod` is not used anywhere, although `contracts.md` asks for it.
  - The gaps are in the findings below.
- **Licences.** The three example pieces and the piano samples are present and attributed. The problems are in the findings below.
- **Property tests.** They state the property in the test name, for example `"property: a longer reach never gives a smaller hand size"`. That is acceptable, but `testing.md` asks for a comment.
  - `judge`, `handsize`, `bars`, `layers` and `fingering` pin a seed and run count. I did not confirm this for `rollover`, `notation`, `transfer` and `contracts`.
  - One edge is untested: one Space press matching two thumb notes less than 300 ms apart (see finding 5).

## Findings

| # | Location | Sev | Issue | Fix |
|---|---|---|---|---|
| 1 | `README.md:47` (License: "TBD"), `LICENSE` | **High** | The repo is MIT, but `public/examples/moonlight_sonata_mvt1.musicxml` is CC BY-SA 2.5 and the piano samples are CC BY 3.0. Nothing at repo level says MIT does not cover them. Devpost requires a detectable licence and attribution. | Fill in the README licence section with a table: code is MIT, Moonlight is CC BY-SA 2.5, Salamander is CC BY 3.0, Ode to Joy is MIT, Clair de Lune is public domain. Link each `ATTRIBUTION.md`. |
| 2 | `src/ui/**`, `index.html` | **High** | Nothing shows the CC BY 3.0 credit (Alexander Holm, Salamander) or the CC BY-SA credit in the running app. `ATTRIBUTION.md` is served but never linked. CC BY requires credit where the work is used. | Add a footer or `#/credits` route listing author, licence, link and changes made, for each asset. Link it from the header. |
| 3 | `public/samples/piano/ATTRIBUTION.md:3-4` | **Medium** | It says "Unmodified". The MP3s are a subset re-hosted by Tone.js, which I believe are re-encoded (not verified). The app also pitch-shifts them at runtime (`audio.ts`, `playbackRate`). The original source link is missing, and the licence is not stated to be CC BY 3.0 **Unported** (if that is the version). | Reword to "subset in MP3 format as hosted by Tone.js; pitch-shifted in the browser". Add the author's original source URL and the exact licence version. Verify these facts. |
| 4 | `public/examples/ATTRIBUTION.md:5-6` | **Medium** | CC BY-SA 2.5 needs the licence notice and URI, the credit, and an indication of changes. The notice and URI are present. The Mutopia piece IDs (276, 1778) and the editions (Berners 1908, Fromont 1905) are asserted but I could not verify them. The ShareAlike scope is not stated. | Verify the IDs and the licence on the Mutopia pages, and record the date. State that the ShareAlike obligation covers the Moonlight file only, and that the MIT code is a separate work. Add the typesetter name and link to the card text in `io/examples.ts:4`. |
| 5 | `core/judge/index.ts` ~55-60 (`used.has(i) && t.key !== "Space"`) | **Medium** | A Space press is never marked used. Notes in the same hand 300 ms apart or less can both match one press, so the second note gets "late" credit (0.35) for no press. L-13 covered the "holding" path but not this one. | Allow a press to serve several Space targets only when their `startMs` are within about 30 ms, as `Game.tsx` already does for playback. Add a property test: a press never serves two thumb notes more than 30 ms apart. |
| 6 | `io/omr.ts:27-29`, `ui/practice/Practice.tsx:48-55,97-99` | **Medium** | The client has no schema for the OMR reply, and it uses error codes it does not return. `v.pages.map((p) => (p as {musicxml}).musicxml)` throws on `null`. An empty `pages` array reaches `concatScores`. A network error is never turned into `NETWORK`, and a parse error is never turned into `SCORE_PARSE`, although both exist in `core/contracts.ts`. The user sees `String(e)`. The example fetch does not check `r.ok`. | Add a typed `parseOmrReply` (`zod`, or a hand-written validator that tolerates unknown fields) and test it. Wrap `fetch` errors as `NETWORK` and parse errors as `SCORE_PARSE`, and show `AppError.message`. Reject empty `pages`. |
| 7 | `ui/app/settings.ts:24-25` | **Medium** | `localStorage.getItem` and `setItem` are outside the `try`. They throw in private mode or when storage is full or blocked, and the app crashes at startup. | Wrap both calls and fall back to in-memory defaults. Add a test for `parseSettings`: arbitrary string input never throws. It has no test now. |
| 8 | `ui/practice/Practice.tsx:~146` (upload card) | **Medium** | R8.1: the PDF goes to a third-party Modal service. The card says only "Up to 8 pages, printed music". There is no notice that the file is sent to a remote server. | Add a line before upload: "Your PDF is sent to our score-reading service and deleted after processing" (state the real retention), or ask for consent. |
| 9 | `io/audio.ts:~50-57,26-31` | **Low** | R11.1 says "not a synthesizer". If the samples fail to load, or play before they load, the app silently plays a triangle-wave synth. | Show "Piano samples not loaded" in the UI, or wait on `loadPiano()` before the Start button enables. |
| 10 | `ui/game/Game.tsx` (key handlers) | **Low** | There is no `blur` handler. If the window loses focus while a key is down, the `keyup` is lost. `upMs` stays `null` and the note counts as held to the end. `KeyCheck` handles this. | Add `addEventListener("blur", …)` that closes all open keys at the current time. |
| 11 | `ui/keycheck/KeyCheck.tsx:~32` | **Low** | `preventDefault()` runs on every key, including Tab, F5 and F12. Keyboard users cannot leave the page with Tab, and F5 does not reload. | Skip `preventDefault` for keys that are not in the layout, or pin only when the page is focused. |
| 12 | `ui/handsize/HandSize.tsx`, `settings.pxPerMm` | **Low** | The saved calibration breaks silently after browser zoom or a monitor change. | Store `devicePixelRatio` with the scale and ask for recalibration when it differs. |
| 13 | `tests/` | **Low** | No tests for `keymap`, `parseSettings`, `io/omr.ts`, or `audio.ts` `SAMPLES` against the files in `public/samples/piano`. No UI tests at all. T21's `tests/core/fingering-pbt.test.ts` is not in the listing. | Add the small tests above. Check whether T21 left its file elsewhere. |
| 14 | `tests/fixtures/ATTRIBUTION.md` (outside the listed scope) | **Low** | "Public domain" is stated without piece IDs or typesetters. Mutopia typesetting is sometimes CC BY-SA. R8.2 asks you to record the source and licence next to each file. | Add the Mutopia IDs and licences per file, and verify them. |

## Requirements coverage

I treat "tested" as automated tests in `tests/core`. There are no UI tests.

| Req | Implemented | Tested | Gap |
|---|---|---|---|
| R1 | 1.1 (OMR service, upload). 1.2 (`repairBars`, a review count is shown). 1.4 (message plus example buttons). 1.5 (three pieces, source on the card). | core: bars, score, examples | **1.3** has no bar correction screen (T10 open). 1.4 has no explicit "offer" button, only the always-visible pieces. |
| R2 | 2.1 to 2.5 (`makeLayer`, hand choice, bar-length properties). | layers | Not re-read this review. |
| R3 | 3.1 listen with a tempo slider. 3.2 note cursor on the sheet and highlight on the roll. | none (UI) | The current **finger** is not highlighted. |
| R4 | 4.1 to 4.4 (sizes, flags with bar and reason, override and recompute). 4.6 (timing test under 1 s on 600 notes). 4.7 (calibration, real-size keys, size choice). | fingering, handsize | **4.2** shows no on-screen keyboard with fingers, only the roll and the sheet (no `ui/fingering`, T7 differs from the code). **4.5** has no "recompute for this passage" offer. |
| R5 | 5.1 (nine keys, shared Space, hold). 5.2 (falling lanes, pitch sounds). 5.4 grades (50 and 120 ms). 5.5 (tempo down to 50 percent, bar range). 5.6 (keyboard check). | judge, rollover | **5.3** chords on keys that do not register: no handling. **5.4** the windows are fixed, there is no UI to change them, and `Game.tsx` ignores the `Windows` argument. **5.5** a bar range exists but there is no loop. |
| R6 | 6.1 (accuracy, offset and spread per bar). 6.3 (hurried and dragged bars, listed). | judge (report) | **6.2** no ABRSM mapping (open). 6.3 is not shown on the score itself. |
| R7 | none (stretch) | none | Not started. |
| R8 | 8.2 (licences recorded). | none | **8.1** no notice before upload (finding 8). Repo licence not documented (finding 1). |
| R9 | 9.1 (grey masked notes, not judged). 9.2. 9.4 (`fingerPiece`, then `forNotes`; overrides apply in every layer). | notation, transfer | 9.4 has an open bug: notes beyond five per hand and infeasible overrides fall back to `?? 1` in `transfer/index.ts` (F8 and F9). |
| R10 | 10.1 (OSMD sheet music). 10.2 (fingers on sheet and falling notes). 10.3 (cursor in preview and game). | notation | UI untested. |
| R11 | 11.1 (Salamander samples). 11.2 (hands default "both"). | none (UI) | 11.1 falls back to a synth without telling the user (finding 9). |

The task list marks T10 and T9 as partly done, which matches the table. T7 and T6 are marked done, but R4.2 shows no on-screen keyboard.

## Three most important fixes

1. **Licence and credit (findings 1, 2, 3, 4).** Fill in the README licence table, add an in-app credits page, and correct "Unmodified". This is a disqualification-level risk in the rules. The work is about an hour, with no code risk.
2. **Upload notice and edge validation (findings 8, 6, 7).** Add a privacy line to the upload card (R8.1), a typed OMR-reply parser that produces `NETWORK` and `SCORE_PARSE`, and a `try` around `localStorage`. These stop the app crashing on a malformed reply or blocked storage.
3. **Close the visible requirement gaps (R4.2, R5.4, R5.3).** The first two are the likeliest for a judge to notice. For R5.4, pass a `Windows` setting from a settings control to `judgeRun` and `gradeOf`. For R4.2, the minimum is a read-only keyboard strip under the sheet showing the selected note's finger. Fix finding 5 (Space matching two notes) at the same time, since it affects scoring.

Do the first now. Cut R5.3 and R6.2 first if time runs short.
