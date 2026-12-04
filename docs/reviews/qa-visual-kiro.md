# Visual QA (Playwright MCP), 2026-12-05, app at localhost:5173
Checks 1-3 were done in earlier runs and are not re-judged here. Checks 4-9 ran in this run (5 new screenshots, prefix `v3-`).

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Five pieces load, sheet + roll | done earlier | qa-1-minuet.png, qa-1-moonlight.png, v2-1-*.png |
| 2 | Moonlight layers 1-4 | done earlier | moonlight-layer1/2/4.png |
| 3 | Octave Climb small vs large | done earlier | v2-* and earlier run |
| 4 | Flag click marks bar on sheet and roll | PASS | v3-4-flag-click.png. Nocturne, layer 4, small hand: "36 passages flagged". Clicking a flag selects the note (white outline on roll), shades bar 1 on sheet and roll, and shows the finger buttons. |
| 5 | Tempo 30%-200% | PASS | DOM: range min 0.3, max 2, step 0.05, default 70%. No screenshot. |
| 6 | Click-to-play | PASS | v3-6-click-play.png. Click on empty roll space in bar 3 gives button "▶ Listen from bar 3". Clicking a note then shows "G3 in bar 2, left hand. Finger: 1-5" and leaves the label at bar 3. |
| 7 | Export | PASS | Panel text: "This version only: layer 1, bars 1-8, both hands, with your fingering." (matched the current state). "Download MusicXML" gave `Minuet_in_G_layer1_bars1-8.musicxml`, 10 KB, valid `score-partwise`, 40 notes, title "Minuet in G". Print dialog not judged. Downloaded copies were deleted. |
| 8 | Upload guard | PASS (both) | v3-8-text-pdf.png, v3-8-lined-pdf.png. Message: "Selection 1 does not look like sheet music: no five-line staff was found. ... Nothing was uploaded." No non-GET request was sent in either case. |
| 9a | #/keys | PASS | No saved screenshot (my capture was overwritten). I viewed the page: "Check your keyboard", key map, pins, per-piece table. Accessibility snapshot: page-2026-12-04T19-28-52-920Z.yml. No errors. |
| 9b | #/credits | n/a, page removed on purpose | v3-9-credits.png. After a reload, `#/credits` shows the home page (hero + steps) and the nav has no Credits link. See D1. |

## Console
- `GET /favicon.ico` 404 on every load (harmless, but visible in devtools).
- `GET /src/ui/app/Credits.tsx?t=...` 404, `[vite] Failed to reload /src/ui/app/Credits.tsx`, and `ERR_EMPTY_RESPONSE` for `Practice.tsx?t=...`. These appeared while I was testing, and the page reset from Nocturne to Minuet at the same time. Most likely someone edited source during the run (hot reload), so they are probably not an app defect.
- Nothing else apart from the AudioContext warning.

## Defects, worst for a 3-minute demo first
Triage by the author, 2026-12-05: D1 is not a defect (the Credits page was removed at the user's request; credits are a footer now). D3 was fixed (the app has an icon). D2 and D4 stand.

1. **D1: `#/credits` does not open Credits.** Repro: open http://localhost:5173/#/credits and reload. Home page shows, no Credits nav link (earlier runs showed a Credits link). Likely tied to the Credits.tsx hot-reload failure above. Re-test after the source settles. Matters because the credits page carries the score licences judges check.
2. **D2: Flags appear only on higher layers or small-hand heavy pieces.** Repro: Moonlight layer 1 and Octave Climb layer 1 (small) show no flagged list. Not a bug, but a demo of flags must use Nocturne layer 4. The list is collapsed above 6 flags ("36 passages", closed by default), so one extra click is needed on camera.
3. **D3: favicon 404.** Repro: load any page, read console. Cosmetic.
4. **D4: Instability during hot reload.** The app reset its selected piece mid-session when source changed. Do not record the video against a dev server that is being edited.

## Not checked
- The print dialog (headless).
- Audio output and playback timing (autoplay blocked, no audio device).
- Check 9a has no screenshot file (see table).
- Whether the sheet marks the clicked flag's bar at pixel level beyond the shaded box visible in v3-4-flag-click.png.
- "Read the whole PDF" and any real upload (forbidden by the brief).
