# Rubatone

> Learn a piano piece on the computer keyboard you already have, with fingering that fits your hand and notes added layer by layer.

**Try it:** https://rubatone.pages.dev

## Category: Frankenstein

> *Frankenstein: stitch together seemingly incompatible technologies into one app.*

Rubatone is built from parts that were never meant to meet:

| Part | Where it comes from | Why it should not fit |
|---|---|---|
| Printed sheet music | 19th-century engraving, scanned to PDF | Paper made for human eyes, not software |
| A neural optical music recognizer (homr, ONNX) | Computer-vision research, Python | A heavy model that cannot run in a static web page |
| Serverless containers (Modal) | Cloud batch computing | Starts a fresh machine per line of music, then vanishes |
| A notation engraver (OpenSheetMusicDisplay) | Music publishing | Draws scores; knows nothing about games or hands |
| A Viterbi fingering search | Speech recognition and algorithms research | Moved here to choose piano fingers |
| A credit card as a ruler | The ISO/IEC 7810 ID-1 card size (85.60 mm) | Turns any screen into a calibrated measuring tool for your hand |
| Falling-note lanes | Rhythm games | Games score taps, not phrasing, and never use fingering |
| The QWERTY keyboard | Typewriters | 9 keys and their electronics stand in for 88 piano keys and 10 fingers |

The stitch that holds it together: each **finger** is one **computer key** (`A S D F` for left-hand fingers 5-2, `J K L ;` for right-hand fingers 2-5, Space for both thumbs). So the fingering engine decides which key you press, the game teaches the fingering a pianist would use, and a piece read from a photocopy ends up under your hands on a laptop.

## The problem

Learning a piece you love is blocked at every step:

- **No piano nearby.** Students in dorms, people at work or travelling, families that cannot afford or fit an instrument.
- **The score is too hard.** The piece you want is printed only as the full score. Easier arrangements cost money, rarely exist for less-known pieces, and are a different piece by the time they are simple enough.
- **Fingering is missing or wrong for your hand.** Many editions print none, and editors finger for large adult hands. Small hands strain, and children and many adults build bad habits.
- **Getting your own piece into an app is tedious.** Apps play their own catalogue; entering notes by hand takes hours.
- **Practice gives no feedback.** Alone, you cannot tell whether you rush, drag, or always fail the same bar.

## What goes in and what comes out

| You give it | You get back |
|---|---|
| A printed PDF score (up to 8 pages), or one of the five demo pieces | The score as notation and a piano roll, in four difficulty layers |
| Your hand size: small, medium or large, or measured on screen against a credit card | Fingering for every note, computed for that hand, with hard spots flagged |
| Your choice of layer, bars, hands and tempo (30% to 200%) | Playback with a real piano sound, from any point you click |
| Your play on the computer keyboard | Accuracy and timing per bar, and up to three things to practise next |
| A keyboard check (hold keys together) | Which songs and passages your keyboard can play, and warnings where it cannot |
| A click on Export | A printable PDF or a MusicXML file of your easier version, with fingering |

Everything except reading a PDF runs in your browser. Uploaded images are read and then deleted; finished readings and your finger changes are saved only in your browser.

## Features, and why you would use them

| Pain point | Feature | How it solves it |
|---|---|---|
| "I only have the PDF, and typing the notes in would take all evening" | **PDF upload with line selection.** The pages are shown; drag over the lines you want. Each line is read by optical music recognition in its own container, all at the same time. | A few lines read in about 14 s instead of minutes, and you only pay attention to the passage you are learning. |
| "I uploaded the wrong file and waited for nothing" | **Sheet-music guard.** A staff-line detector checks every selection in the browser before upload, and again on the server. | Text, photos and lined paper are refused at once, with a reason, and nothing is sent. |
| "I don't want to upload the same score every time" | **Saved scores.** Each reading, and your finger changes, are kept in your browser. | Reopening the same PDF and lines is instant, and the score never leaves your device again. |
| "The full score is too hard, and arrangements are a different piece" | **Four layers of the same piece**: tune plus held bass (about Grade 1), tune plus bass line (Grade 2), up to three notes per hand (Grade 3+), full score. Notes outside the layer stay on the sheet in grey; the notes each layer adds are outlined and listed by bar. | You learn the real piece from day one, and each layer adds notes to what your hands already know, rather than replacing it. |
| "When I move up a level, all my fingering changes" | **Fingering computed once on the full score.** | A note keeps its finger in every layer, so practice at layer 1 carries over to layer 4. |
| "Editions are fingered for big hands" | **Hand measurement and hand-sized fingering.** Measure your span against a credit card and real-size keys on screen; compare small and large hands side by side. | The fingering never asks for a stretch your hand cannot make. Octave Climb shows it: a small hand plays every octave 1-5, a large hand switches to 1-4 where that is easier. |
| "I find out a passage is impossible only after failing it ten times" | **Flags before you play.** Stretches beyond your reach, big hand shifts, thumbs on black keys and finger crossings are listed; click one to mark its bar on the sheet and the roll. Override any finger and the neighbours are recomputed. | You see the hard spots first and decide how to finger them. |
| "I don't know how it should sound slowly" | **Listen**, with a sampled concert grand. Change the layer or tempo while it plays; click anywhere on the sheet or the roll to jump there. | You hear exactly the version you are practising, at your speed, from the bar you are stuck on. |
| "I have no piano" | **Play on the computer keyboard.** Falling notes in nine lanes, one per finger; held notes must be held; the sheet scrolls above; the other hand can play along. | Practise the fingering and rhythm anywhere you have a laptop. |
| "My laptop drops keys and I think it was me" | **Keyboard check.** It records which key combinations your keyboard registers at once; the practice screen warns when a passage needs more, and the report says when a miss may be the keyboard. | Honest scoring: you are not blamed for your hardware, and you know which pieces your keyboard can handle. |
| "I can't tell what I'm doing wrong" | **Report.** Timing per bar (early, late, hurried, dragged), accuracy, and at most three suggestions. | One clear next step instead of a wall of numbers. |
| "I want to practise on a real piano, or give it to my teacher" | **Export.** Print or save as PDF, or download MusicXML, of the exact version being practised: layer, bars, hands and fingering, with a title saying which. | The easier, fingered version leaves the app and goes onto a music stand or into MuseScore. |

| Demo piece | Era | Level | Excerpt |
|---|---|---|---|
| Minuet in G (BWV Anh. 114) | Baroque | Easy | bars 1-8 |
| Moonlight Sonata, 1st movement | Classical | Middle | bars 1-6 |
| Chopin Nocturne Op. 9 No. 2 | Romantic | Middle-harder | bars 1-4 |
| Clair de Lune | 20th century (1905) | Harder | bars 1-5 |
| Octave Climb | Hand-size demo | Easy | 8 bars of octaves: a small hand plays 1-5 throughout, a large hand switches to 1-4 on the F♯, G♯ and A♯ octaves |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (static site on Cloudflare Pages)"]
    PDF["PDF picker<br/>pdf.js: pages, drag to select lines"]
    Guard["Staff detector<br/>refuses non-music before upload"]
    Parse["MusicXML parser<br/>and bar repair"]
    Layers["Layers 1-4"]
    Finger["Fingering engine<br/>Viterbi search, hand size"]
    Hand["Hand measurement<br/>credit card ruler"]
    KeyChk["Keyboard check<br/>key combinations"]
    Sheet["Sheet music<br/>OpenSheetMusicDisplay"]
    Roll["Piano roll"]
    Audio["Listen<br/>Web Audio piano samples"]
    Game["Falling-note game<br/>9 keys = 10 fingers"]
    Judge["Judge and report"]
    Export["Export<br/>print or PDF, MusicXML"]
    Store[("IndexedDB and localStorage<br/>saved scores, settings")]
  end

  subgraph Modal["Score-reading service (Modal, Python)"]
    Web["Web endpoint, FastAPI<br/>always warm: checks, caps, jobs"]
    Render["Render<br/>PyMuPDF: page to PNG"]
    Reader["Readers, one per line, in parallel<br/>staff check, then homr OMR"]
  end

  Examples["Demo pieces<br/>MusicXML"] --> Parse
  PDF --> Guard -->|"PNG lines"| Web
  PDF -->|"whole PDF"| Web
  Web --> Render --> Reader
  Web -->|"line images"| Reader
  Reader -->|"MusicXML per line"| Web -->|"poll job"| Parse
  Parse --> Store
  Parse --> Layers --> Finger
  Hand --> Finger
  Finger --> Sheet & Roll & Game & Export
  Layers --> Audio
  KeyChk --> Game
  Game --> Judge
```

Everything in the browser is pure TypeScript domain logic (`src/core`, no I/O) behind thin UI and I/O layers, so every rule is covered by property tests. The service only reads images; it keeps nothing.

## Tech stack

| Layer | Technology | Used for |
|---|---|---|
| App | React 19, TypeScript 7, Vite 8 | Single-page app, no backend of its own |
| Notation | OpenSheetMusicDisplay 3 | Drawing the score, the cursor, grey and highlighted notes, fingering, printing |
| PDF | pdf.js (pdfjs-dist 6) | Page previews, cropping selected lines at 300 dpi |
| Sound | Web Audio API, Salamander Grand Piano samples | Listening with a real piano sound, scheduled ahead for steady timing |
| Storage | IndexedDB, localStorage | Saved scores and finger changes, settings and keyboard profile |
| Score reading | homr 0.7.1 (ONNX), PyMuPDF, FastAPI, Python 3.11 | Optical music recognition and PDF rendering |
| Compute | Modal | One container per line in parallel; web endpoint always warm; readers warm 20 minutes after use |
| Hosting | Cloudflare Pages | Static site at rubatone.pages.dev |
| Testing | Vitest, fast-check, pytest, Hypothesis, Playwright | Unit and property tests in both languages; browser checks |
| Built with | Kiro: specs, bugfix specs, steering, hooks, custom agents, MCP | See [How we used Kiro](#how-we-used-kiro) |

## Run it locally

Needs Node 20 or later. The app uses the deployed score-reading service, so nothing else is needed to try uploads.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # vitest + fast-check property tests
npm run typecheck
```

## Deploy the app (Cloudflare Pages)

```bash
npx wrangler login   # once
npm run deploy:web   # builds, then uploads dist/ to the Pages project "rubatone"
```

The first deploy to a new account needs the project created first: `npx wrangler pages project create rubatone --production-branch main` (newer wrangler versions may ask for `--force` to create a classic Pages project). The site is served at `https://rubatone.pages.dev`.

## Run your own score-reading service (Modal)

Needs Python 3.11 or later and a Modal account.

```bash
pip install modal && modal token new          # once
npm run deploy:omr                           # modal deploy services/omr/app.py
READER_WARM=1 modal deploy services/omr/app.py   # optional: keep one reader warm (about $0.13 an hour)
echo "VITE_OMR_URL=https://<your-workspace>--rubatone-omr-web.modal.run" > .env.local
cd services/omr && python -m pytest          # service tests (pytest + hypothesis)
```

The service accepts uploads only from `localhost` and `*.rubatone.pages.dev`. If you deploy the app under another name, add its address to `ALLOWED_ORIGINS` in `services/omr/app.py`. The web endpoint is always warm (about $5 a month); readers start on demand and stay warm for 20 minutes after use. The service also refuses images with no five-line staff, and caps jobs per day and per address.

## Project layout

```
src/core/      pure domain logic, no I/O: score parser, bar repair, layers, fingering, judge, report, notation, crop, staff detection, key combinations
src/io/        browser I/O: audio sampler, OMR client, example pieces, saved scores (IndexedDB)
src/ui/        React screens: practice, game, report, hand size, keyboard check, PDF picker, credits
services/omr/  Modal service: PDF or line images in, MusicXML out (FastAPI + homr)
tests/         unit and property tests; tests/fixtures holds machine-read scores
public/        demo pieces and piano samples, with attribution files
.kiro/         steering, specs, bugfix specs, hooks, custom agents, skill, MCP settings
docs/          Kiro ledger, bug log, Kiro's review reports
```

## How we used Kiro

Kiro worked as reviewer, debugger, test writer and fixer. It found defects, proved each one with a failing property test, wrote the bugfix spec, then fixed the code. The full ledger, with commits and test counts for every contribution, is in [`docs/kiro.md`](docs/kiro.md).

| Kiro feature | What we set up | What it caught or did |
|---|---|---|
| Specs | [`.kiro/specs/rubatone-core/`](.kiro/specs/rubatone-core/) requirements R1-R12, design, tasks; [`pdf-preview`](.kiro/specs/pdf-preview/) | User feedback became requirements R9-R12 during the build; Kiro wrote the PDF preview spec |
| Bugfix specs | 9 in [`.kiro/specs/`](.kiro/specs/), 7 written by Kiro | Each records root cause plus current, expected and unchanged behaviour before the fix |
| Custom agents | [`contract-auditor`](.kiro/agents/contract-auditor.json), [`pbt-verifier`](.kiro/agents/pbt-verifier.json) | 32 review findings across two waves, including an uncapped upload and a licence-credit gap; 4 failing fingering properties (P1-P4) |
| Property tests | fast-check and hypothesis | Impossible finger spans (an octave on fingers 3-5), melodic fingering that ignored hand position (P8-P10), one Space press scoring two notes, ties across barlines |
| Steering and lessons ledger | [`.kiro/steering/`](.kiro/steering/), [`lessons-learned.md`](.kiro/steering/lessons-learned.md) | Rules every run must follow; Kiro added L-14 to L-20, and later runs record which lesson prevented an error |
| Hooks | `post-save-fast-check`, `stop-wave-audit` | Fast tests on save; the lessons ledger is updated at the end of each run |
| MCP | [Playwright](.kiro/settings/mcp.json) | Kiro drives the running app and screenshots each screen for visual QA |
| Skill | `wave-handoff` | Hand-off checklist between build waves |

Every defect, who found it and how it was fixed: [`docs/bugs.md`](docs/bugs.md).

## License

The project code is MIT licensed (see [`LICENSE`](LICENSE)). Some bundled assets have their own licences, which the MIT licence does not cover:

| Asset | Author / source | Licence | Details |
|-------|-----------------|---------|---------|
| Rubatone source code | This project | MIT | [`LICENSE`](LICENSE) |
| Minuet in G, bars 1-8 (`public/examples/minuet_in_g.musicxml`) | Mutopia Project piece 75, maintained by Allen Garvin | Public domain | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Moonlight Sonata, bars 1-6 (`public/examples/moonlight_sonata_mvt1.musicxml`) | Mutopia Project piece 276, typeset by Stewart Holmes | CC BY-SA 2.5 | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Chopin Nocturne Op. 9 No. 2, bars 1-4 (`public/examples/chopin_nocturne_op9_2.musicxml`) | Mutopia Project piece 1590 (source G. Schirmer 1881) | CC BY-SA 3.0 | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Clair de Lune, bars 1-5 (`public/examples/clair_de_lune.musicxml`) | Mutopia Project piece 1778, typeset by Keith OHara | Public domain | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Salamander Grand Piano V3 samples (`public/samples/piano/`) | Alexander Holm | CC BY 3.0 | [`public/samples/piano/ATTRIBUTION.md`](public/samples/piano/ATTRIBUTION.md) |

The ShareAlike conditions of the Moonlight and Nocturne files apply to those files only. The app also lists these credits at `#/credits`.
