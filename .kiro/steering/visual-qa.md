---
inclusion: manual
---

# Visual QA with Playwright MCP

How Kiro checks the running app by looking at it. Run it after a change to anything on screen (`src/ui/`), before a deploy, and before recording the demo. Results go in [`docs/reviews/qa-visual-kiro.md`](../../docs/reviews/qa-visual-kiro.md).

## Where the checks come from

1. The requirements in [`.kiro/specs/rubatone-core/requirements.md`](../specs/rubatone-core/requirements.md) (R1-R16). Each check below names what the spec says should be visible.
2. User reports during the build (tempo, click to play, export, the upload guard). Each became a requirement and then a check.
3. Anything a past run found: add a check when a visual bug is fixed, so it cannot come back unseen.

The first checklist was written by the human author as the prompt for the first QA run, then moved here so the runs are repeatable.

## Setup

- The app runs at http://localhost:5173 (`npm run dev`). Do not start or stop it from the run.
- The Playwright server is configured in [`.kiro/settings/mcp.json`](../settings/mcp.json): headless Chromium, 1400x1000, screenshots saved in `docs/showcase/qa/`.
- Do not change source files. Write only screenshots and the report.
- Upload only `tests/fixtures/not-music-text.pdf` and `tests/fixtures/not-music-lined.pdf`. Never upload a real score, and never click "Read the whole PDF".

## The checks

Say pass or fail for each, with the screenshot file as evidence.

1. `#/practice`: each of the five pieces loads with the sheet music and the piano roll together.
2. Moonlight, layers 1 to 4: notes outside the layer are grey on the sheet; notes the layer adds are outlined and listed by bar; clicking a listed bar marks it on the sheet and the roll.
3. Octave Climb, hand size Small then Large: fingering differs (1-5 on every octave for small; 1-4 on some for large).
4. Clicking a flag in the flags list marks its bar on the sheet and the roll; clicking it again clears the mark.
5. The tempo slider runs from 30% to 200%.
6. Click to play: click empty space in the piano roll in bar 3; the Listen button reads "Listen from bar 3". Click a note: its finger buttons appear instead.
7. Export: the Export section describes the current layer, bars and hands; "Download MusicXML" downloads a file. (The print dialog cannot be judged headless.)
8. Upload guard: with each fixture above, "Select whole page 1" then "Read 1 selection" shows a "does not look like sheet music" message and sends nothing.
9. `#/hand` and `#/keys` open without errors; the piano keys on both are readable without sideways scrolling at 1400 px.
10. The header shows the Small/Medium/Large buttons; changing one changes the fingering on the sheet and the roll straight away.

Read the browser console after each step and list errors (ignore the AudioContext autoplay warning).

## Report

A table of check, result, evidence; then defects ranked by how much they would hurt a 3-minute demo video, each with steps to reproduce. Say honestly what could not be checked (audio, the print dialog). Under 120 lines. Add a lessons-learned row only if it would help a later run.

## Run it

```bash
kiro-cli chat --no-interactive --trust-workspace \
  --trust-tools=fs_read,fs_write,run_command,execute_bash,grep,glob,@playwright \
  "Run the visual QA in .kiro/steering/visual-qa.md and write the report."
```
