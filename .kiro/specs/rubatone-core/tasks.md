# Rubatone: Tasks (draft 1)

Each task names its requirement and the directory it owns, so parallel tasks never edit the same files. Riskiest work comes first. Mark a task done only after its tests pass.

## Wave 0: derisk (done)
- [x] OMR accuracy on seven pieces and a damaged copy (Modal). `spikes/omr-bench`
- [x] OMR speed and memory on a 2-core machine (Codespace). `spikes/omr-bench/codespace_latency2.sh`
- [x] Keyboard rollover test: best was 9 keys together; ' ghosts with K L ;. Decision: A S D F / J K L ; plus a shared Space. Full-keyboard finder in `spikes/key-rollover/keyboard.html`.
- [~] Audio transcription spike (stretch R7) on Modal. `spikes/audio-transcribe`

## Wave 1: pure core (parallel, one worktree each)
- [x] T1 Score model and MusicXML parser (R1.1). `src/core/score`. Round-trip property test, run on the homr outputs.
- [x] T2 Bar check and repair (R1.2). `src/core/bars`. Idempotence and "repaired bars add up" properties. Depends on T1 types only.
- [x] T3 Layers (R2). `src/core/layers`. Subset and bar-length properties.
- [x] T4 Fingering search and difficulty flags (R4.1 to R4.4). `src/core/fingering`. Properties listed in the design.
- [x] T5 OMR service on Modal (R1.1, R1.4). `services/omr`. `POST /` returns a job id; `GET /jobs/{id}` reports pages done, then MusicXML per page. Deployed: https://han-qi91--rubatone-omr-web.us-east.modal.run

Handoff after Wave 1: tests pass, a report per task, and the user reviews before anything is pushed.

## Wave 2: product surfaces (after Wave 1 merges)
- [x] T5b App shell first, alone: Vite + React, routing, shared settings (hand size, key mapping) in `src/ui/app`, `src/io`. Every other Wave 2 screen plugs into it.
- [x] T16 Hand-size check with card calibration and real-size keys (R4.7). `src/core/handsize`, `src/ui/handsize`.
- [x] T6 Score view, playback, current-note highlight (R3). `src/ui/score`.
- [x] T7 Fingering preview and flags on score and keyboard, override and recompute (R4). `src/ui/fingering`.
- [x] T8 Keyboard rhythm game with timing windows and held notes (R5.1 to R5.5). `src/ui/game`, `src/core/judge`. Shared-Space thumb rule.
- [x] T8b Keyboard check screen (R5.6). `src/core/rollover`, `src/ui/keycheck`. Port of the spike page.
- [~] T9 Run report with at most three suggestions (R6). Built; ABRSM wording open (R6.2). `src/core/report`, `src/ui/report`.
- [~] T10 Upload flow and bar correction screen (R1.3). Upload built; correction screen open. `src/ui/import`.

## Wave 2b: user feedback (each task names its requirement)
- [x] T17 Sampled grand piano, Salamander CC BY 3.0 (R11.1). `src/io/audio.ts`, `public/samples/piano`.
- [x] T18 Notation XML with masked notes in grey and fingering on layer notes (R9.1, R10.2). `src/core/notation`. Properties: every note written once, masked count, one fingering per layer note, round trip.
- [x] T19 Sheet music view with cursor in preview and game (R10.1, R10.3). `src/ui/sheet`.
- [x] T20 Both hands by default; finger numbers on falling notes (R11.2, R10.2). `src/ui/practice`, `src/ui/game`.
- [x] T23 Fingering transfers between layers: computed on the full score, filtered per layer; overrides win (R9.4). `src/core/transfer`. Open: fingering engine drops notes beyond five per hand (review F8) and infeasible overrides (F9).
- [ ] T21 Kiro pbt-verifier on fingering: properties for hand direction (ascending right-hand steps take ascending fingers within a position) and no needless finger skips (R4.1). Bugfix spec for each failure.
- [ ] T22 Kiro contract-auditor on wave 2 diff; Kiro default agent checks requirements R1 to R11 against the build and lists gaps.

## Wave 3: ship
- [x] T11 Precompute the three example pieces and add attribution (R1.5, R8.2). `public/examples`.
- [ ] T12 Deploy: Cloudflare Pages for the site, Modal for the OMR service (R8.1).
- [ ] T13 Polish pass: layout, empty states, errors, keyboard hints. Review in a browser with the user.
- [ ] T14 README with run instructions, license check, submission audit.

## Stretch (only if ahead)
- [ ] T15 Recording upload and transcription compared with the Score (R7). Test first on audio synthesized from the MIDI files.
