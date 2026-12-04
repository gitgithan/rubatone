# 🎹 Rubatone

> 🎶 Learn a piano piece on the computer keyboard you already have, with fingering that fits your hand and notes added layer by layer.

![Rubatone, the Frankenstein entry: a piano stitched together from parts never meant to meet: scanned sheet music, a neural music reader, serverless containers, a notation engraver, falling-note lanes, a credit card ruler and a QWERTY keyboard](docs/images/frankenstein_summary.jpg)

🚀 **Try it:** https://rubatone.pages.dev

🎬 **Demo video:** https://www.youtube.com/watch?v=c0TJjZCYg8Q

[![Watch the Rubatone demo on YouTube](https://img.youtube.com/vi/c0TJjZCYg8Q/hqdefault.jpg)](https://www.youtube.com/watch?v=c0TJjZCYg8Q)

## 📸 See it

| | |
|---|---|
| ![Home screen: the keyboard mapping, one key for each finger](docs/images/home.png) | ![Practice screen: Nocturne at layer 4 with a small hand; flagged hard spots are outlined](docs/images/practice-layer4-small-hand.png) |
| **Home.** Nine keys, one per finger, thumbs on Space. | **Practice.** Layer, hands and tempo in the top bar; the fingering on the sheet and the roll follows the hand size you pick. The dashed notes are flagged hard spots. |

**Two kinds of diff.** The Highlight option marks what changes, in orange on the sheet:

| Diff by hand size | Diff by layer of difficulty |
|---|---|
| ![Octave Climb: the notes whose finger changes between a small and a large hand are orange](docs/images/diff-hand-size.png) | ![Moonlight Sonata at layer 2: the notes this layer adds over layer 1 are orange, the notes still masked are grey](docs/images/diff-layer.png) |
| **Fingers that change, small vs large hand.** 8 notes in Octave Climb get a different finger for a large hand; a list gives both ("Bar 1, E5: small 5, large 4"). | **What this layer adds.** Layer 2 of Moonlight adds 4 notes to layer 1 (bar 3 +1, bar 4 +1, bar 5 +2). Grey notes are not in this layer yet; the same notes are outlined on the piano roll. |

**Flags before you play.** The hard spots are listed in plain words ("Bar 2: G♯4, thumb on a black key"). Click one and its bar is shaded on both the sheet and the roll, with that note picked out so you can change its finger. Octave Climb with a small hand has three:

![Octave Climb, small hand: three flags listed in words; the first is clicked and its bar is shaded on the sheet and the roll](docs/images/flag-click.png)

**Play it, then see how it went.** The falling-note game uses nine keys, one per finger. At the end the report shows, for each bar, how many notes you played (the bar's colour) and whether you rushed or dragged (a « or » mark under it), then at most three things to fix. (This run was played by a script, not a person.)

| Play | How it went |
|---|---|
| ![The falling-note game: nine lanes, finger numbers on the notes, the sheet scrolling above](docs/images/play.png) | ![The report: score, bar by bar accuracy, three suggestions](docs/images/report.png) |

**Two checking screens, before you start.**

| Measure your hand | Check your keyboard |
|---|---|
| ![Hand size: real-size piano keys; click the furthest key your little finger reaches](docs/images/hand-size.png) | ![Keyboard check: hold the nine game keys together and see which the keyboard registers](docs/images/keyboard-check.png) |

**The idea that makes it work: a key is a finger, not a note.** On a piano, each key is one pitch. In Rubatone the same key (say `J`) plays a different note every time it comes round, because it stands for a *finger*, not a pitch. The sheet and the falling lanes tell you which note that finger is playing. So you practise what is hard about the piano without a piano: which finger goes where, in what order and at what moment, and that trains hand coordination, even though the sound comes from the app.

Because a key means "this finger" and not "this pitch", the same app can drive **other instruments**. The same lanes could play drums or other percussion: a key per limb or per pad, with notes falling to the beat. We built it for piano; drums would need a new mapping from score to lanes, not a new app.

**Rubbish in, polite refusal out.** A text PDF is stopped in the browser before anything is uploaded:

![The sheet-music guard refusing a page of text](docs/images/upload-guard.png)

## 😖 The problem

Learning a piece you love is blocked at every step:

- **No piano nearby.** Students in dorms, people at work or travelling, families that cannot afford or fit an instrument.
- **The score is too hard.** The piece you want is printed only as the full score. Easier arrangements cost money, rarely exist for less-known pieces, and are a different piece by the time they are simple enough.
- **Fingering is missing or wrong for your hand.** Many editions print none, and editors finger for large adult hands. Small hands strain, and children and many adults build bad habits.
- **Getting your own piece into an app is tedious.** Apps play their own catalogue; entering notes by hand takes hours.
- **Practice gives no feedback.** Alone, you cannot tell whether you rush, drag, or always fail the same bar.

## ✨ Features, and why you would use them

The pain points group into four clusters, each with the feature that answers it:

```mermaid
flowchart LR
  R(["😖 I want to learn a piece I love"])
  R --> A["🔍 Getting my piece in"]
  R --> B["🪄 Making it playable for me"]
  R --> C["🎧 Hearing and practising it"]
  R --> D["📈 Knowing how I'm doing"]
  A --> A1["Only a PDF<br/>→ PDF upload with line selection"]
  A --> A2["Wrong file uploaded<br/>→ Sheet-music guard"]
  A --> A3["Same score every time<br/>→ Saved scores"]
  B --> B1["Score too hard<br/>→ Four layers"]
  B --> B2["Fingering changes per level<br/>→ Fingered once on the full score"]
  B --> B3["Editions fit big hands<br/>→ Hand-sized fingering"]
  B --> B4["Impossible passages found late<br/>→ Flags before you play"]
  B --> B5["A finger feels wrong<br/>→ Change any finger, 1 to 5"]
  C --> C1["Not sure how it sounds<br/>→ Listen, click to jump"]
  C --> C2["No piano<br/>→ Play on the keyboard"]
  C --> C3["Laptop drops keys<br/>→ Keyboard check"]
  D --> D1["Can't tell what is wrong<br/>→ Report"]
  D --> D2["Want it on a music stand<br/>→ Export"]
```

### 🔍 Getting my piece in

| Pain point | Feature | How it solves it |
|---|---|---|
| "I only have the PDF, and typing the notes in would take all evening" | **PDF upload with line selection.** The pages are shown; drag over the lines you want. Each line is read by optical music recognition in its own container, all at the same time. | A few lines read in about 14 s instead of minutes, and you only pay attention to the passage you are learning. |
| "I uploaded the wrong file and waited for nothing" | **Sheet-music guard.** A staff-line detector checks every selection in the browser before upload, and again on the server. | Text, photos and lined paper are refused at once, with a reason, and nothing is sent. |
| "I don't want to upload the same score every time" | **Saved scores.** Each reading, and your finger changes, are kept in your browser. | Reopening the same PDF and lines is instant, and the score never leaves your device again. |

### 🪄 Making it playable for me

| Pain point | Feature | How it solves it |
|---|---|---|
| "The full score is too hard, and arrangements are a different piece" | **Four layers of the same piece**: tune plus held bass (about Grade 1), tune plus bass line (Grade 2), up to three notes per hand (Grade 3+), full score. Notes outside the layer stay on the sheet in grey; the notes each layer adds are outlined and listed by bar. | You learn the real piece from day one, and each layer adds notes to what your hands already know, rather than replacing it. |
| "When I move up a level, all my fingering changes" | **Fingering computed once on the full score.** | A note keeps its finger in every layer, so practice at layer 1 carries over to layer 4. |
| "Editions are fingered for big hands" | **Hand measurement and hand-sized fingering.** Measure your span against a credit card and real-size keys on screen; compare small and large hands side by side. | The fingering never asks for a stretch your hand cannot make. Octave Climb shows it: a small hand plays every octave 1-5, a large hand switches to 1-4 where that is easier. |
| "I find out a passage is impossible only after failing it ten times" | **Flags before you play.** Stretches beyond your reach, big hand shifts, thumbs on black keys and finger crossings are listed; click one to mark its bar on the sheet and the roll. Override any finger and the neighbours are recomputed. | You see the hard spots first and decide how to finger them. |
| "The suggested finger feels wrong to me, or my teacher uses another" | **Change any finger.** Click a note on the piano roll and pick 1, 2, 3, 4 or 5. | Your choice is kept and the fingers around it are recomputed so the hand still makes sense; the sheet, the roll, the game and the printed export all use your fingering, and it is saved in your browser with the score. |

### 🎧 Hearing and practising it

| Pain point | Feature | How it solves it |
|---|---|---|
| "I don't know how it should sound slowly" | **Listen**, with a sampled concert grand. Change the layer or tempo while it plays; click anywhere on the sheet or the roll to jump there. | You hear exactly the version you are practising, at your speed, from the bar you are stuck on. |
| "I have no piano" | **Play on the computer keyboard.** Falling notes in nine lanes, one per finger; held notes must be held; the sheet scrolls above; the other hand can play along. | Practise the fingering and rhythm anywhere you have a laptop. |
| "My laptop drops keys and I think it was me" | **Keyboard check.** It records which key combinations your keyboard registers at once; the practice screen warns when a passage needs more, and the report says when a miss may be the keyboard. | Honest scoring: you are not blamed for your hardware, and you know which pieces your keyboard can handle. |

### 📈 Knowing how I'm doing, and taking it with me

| Pain point | Feature | How it solves it |
|---|---|---|
| "I can't tell what I'm doing wrong" | **Report.** Timing per bar (early, late, hurried, dragged), accuracy, and at most three suggestions. | One clear next step instead of a wall of numbers. |
| "I want to practise on a real piano, or give it to my teacher" | **Export.** Print or save as PDF, or download MusicXML, of the exact version being practised: layer, bars, hands and fingering, with a title saying which. | The easier, fingered version leaves the app and goes onto a music stand or into MuseScore. |

| Demo piece | Era | Level | Excerpt |
|---|---|---|---|
| Minuet in G (BWV Anh. 114) | Baroque | Easy | bars 1-8 |
| Moonlight Sonata, 1st movement | Classical | Middle | bars 1-6 |
| Chopin Nocturne Op. 9 No. 2 | Romantic | Middle-harder | bars 1-4 |
| Clair de Lune | 20th century (1905) | Harder | bars 1-5 |
| Octave Climb | Hand-size demo | Easy | 8 bars of octaves: a small hand plays 1-5 throughout, a large hand switches to 1-4 on the F♯, G♯ and A♯ octaves |

## 📥📤 What goes in and what comes out

| You give it | You get back |
|---|---|
| A printed PDF score (up to 8 pages, a cost and time cap: every line is read by two engines), or one of the five demo pieces | The score as notation and a piano roll, in four difficulty layers |
| Your hand size: small, medium or large, or measured on screen against a credit card | Fingering for every note, computed for that hand, with hard spots flagged |
| Your choice of layer, bars, hands and tempo (30% to 200%) | Playback with a real piano sound, from any point you click |
| Your play on the computer keyboard | Accuracy and timing per bar, and up to three things to practise next |
| A keyboard check (hold keys together) | Which songs and passages your keyboard can play, and warnings where it cannot |
| A click on Export | A printable PDF or a MusicXML file of your easier version, with fingering |

Everything except reading a PDF runs in your browser. Uploaded images are read and then deleted; finished readings and your finger changes are saved only in your browser.

## 👻 Built with Kiro

Kiro was not only an autocomplete here. It worked as the project's **reviewer, debugger, test writer and fixer**, in a loop that turns a suspicion into a failing property test, a bugfix spec, a fix, and a lesson every later run must obey.

- **More than 40 defects found** across two spec audits and its bug hunts; **25 fixed by Kiro itself**, most of them proved first by a test that failed on the old code.
- **9 of the 11 bugfix specs** in [`.kiro/specs/`](.kiro/specs/) written by Kiro, plus the PDF preview feature spec.
- **9 binding lessons** (L-14 to L-22) that Kiro added to the steering ledger; later runs cite the lesson that stopped them repeating a mistake.
- **Two custom agents**, hooks on save and at the end of each run, and **Playwright over MCP** so Kiro can click through the running app.

The full story is in [How Kiro built Rubatone](#how-kiro-built-rubatone); every contribution, with commits and test counts, is in [`docs/kiro.md`](docs/kiro.md).

## 🧟 Category: Frankenstein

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

## 🤖 How Kiro built Rubatone

Rubatone has hard, checkable rules: a fingering must never ask for a stretch your hand cannot make, a held note must be held, a bar's notes must fill the bar, a non-music upload must be refused. We used Kiro to make those rules explicit and then to attack them.

### 🔁 The loop

```mermaid
flowchart LR
  Spec["Spec<br/>requirements R1-R16<br/>contracts, steering"] --> Agent["Custom agent<br/>contract-auditor or<br/>pbt-verifier"]
  Agent -->|"suspected defect"| Prop["Property test<br/>fast-check, Hypothesis<br/>fails on old code"]
  Prop --> Bugfix["Bugfix spec<br/>current, expected,<br/>unchanged, root cause"]
  Bugfix --> Fix["Fix<br/>no test weakened"]
  Fix --> Hook["Hooks<br/>type check on save,<br/>ledger at end of run"]
  Hook --> Lesson["Lessons ledger<br/>L-14 to L-22"]
  Lesson -->|"binding on every later run"| Agent
  Fix --> QA["Visual QA<br/>Playwright over MCP"]
```

1. **Specs and steering.** Requirements R1-R16 (EARS style), a design and a task list in [`.kiro/specs/rubatone-core/`](.kiro/specs/rubatone-core/); steering files for architecture, contracts and testing that every Kiro run reads first. User feedback during the build became requirements R9-R16.
2. **Custom agents.** [`contract-auditor`](.kiro/agents/contract-auditor.json) is read-only and checks the code against the specs and contracts. [`pbt-verifier`](.kiro/agents/pbt-verifier.json) turns a suspicion into a property test that must fail before anyone fixes anything.
3. **Bugfix specs before code.** Kiro writes current, expected and unchanged behaviour and the root cause, then fixes the code without weakening any test.
4. **Hooks.** `post-save-fast-check` runs the type check (and the linter, where one is set up) on every save; `stop-wave-audit` makes the agent update the lessons ledger before it finishes.
5. **The lessons ledger.** [`lessons-learned.md`](.kiro/steering/lessons-learned.md) is binding steering. Kiro added L-14 to L-22, and later runs record which lesson changed what they did.
6. **MCP.** A Playwright server ([`.kiro/settings/mcp.json`](.kiro/settings/mcp.json)) lets Kiro open the running app, click through it and screenshot each screen. The checklist it follows is in [`.kiro/steering/visual-qa.md`](.kiro/steering/visual-qa.md), derived from the requirements and from user bug reports.

### 🐛 Bugs Kiro caught that would otherwise have shipped

| What Kiro found | How it proved it | What a user would have seen |
|---|---|---|
| The upload endpoint read the whole body before checking its size, accepted any origin, and let anyone start paid jobs | `contract-auditor` review of the service (finding F1) | A public URL that anyone could use to run up the cloud bill |
| The fingering search skipped fingers, drifted out of hand position, and left chord notes unfingered | `pbt-verifier` wrote properties P1-P4 and predicted all four counterexamples before running them | Fingering no teacher would accept |
| An octave fingered 3-5 (reported by the user) | Properties P5-P7 failed on the old span model | Impossible stretches on Moonlight bar 4 |
| One Space press could score two thumb notes | A failing property from the wave 2 audit | Inflated scores |
| The CC BY sample credits and the CC BY-SA Moonlight excerpt were not credited in the app (now a footer on every page) | Licence audit (wave 2) | A disqualification risk for the hackathon |
| The sheet-music guard refused real music: beams on staff lines, short last systems, scans skewed by 0.1° | A fixture shared by the TypeScript and Python tests, and properties in both | Real scores rejected as "not sheet music" |
| Unmarked triplets squeezed onto the last beat | A property over bars that overrun by exactly 3/2 | Machine-read pieces that sound wrong |

Kiro also reports honestly where it disagrees. Asked to fix one triplet bar, it showed from the real reading that the bar could not be recovered, and tested what was true instead. Asked for one fingering pattern on the Nocturne, it explained why its search chose another.

### 📊 By the numbers

| | |
|---|---|
| Kiro contributions recorded, each with evidence | 15 ([`docs/kiro.md`](docs/kiro.md)) |
| Review findings from the two spec audits | 32 ([`docs/reviews/`](docs/reviews/)) |
| Defects fixed by Kiro itself | 25 |
| Bugfix specs written by Kiro | 9 of 11 |
| Lessons Kiro added to the binding ledger | 9 (L-14 to L-22) |
| Tests now | 194 TypeScript (Vitest, fast-check) and 63 Python (pytest, Hypothesis) |

Every defect, who found it and how it was fixed: [`docs/bugs.md`](docs/bugs.md).

## 🏗️ Architecture

```mermaid
flowchart TB
  subgraph UI["UI screens: src/ui"]
    App["app, practice, upload<br/>PdfPicker, PianoRoll, SheetMusic"]
    Play["game, report, handsize, keycheck"]
  end

  subgraph Core["Core logic: src/core, pure, no I/O"]
    Domain["score, bars, layers, fingering,<br/>handsize, notation"]
    Rules["judge, report, keymap,<br/>keyneeds, rollover"]
    Pre["staves, crop, transfer,<br/>omrReply, contracts"]
  end

  subgraph IO["Browser I/O and storage: src/io"]
    OmrClient["omr.ts<br/>examples.ts"]
    Audio["audio.ts<br/>Web Audio piano samples"]
    Lib[("library.ts<br/>IndexedDB and localStorage")]
  end

  subgraph Modal["Score-reading service: services/omr, Modal"]
    Web["app.py web endpoint<br/>FastAPI, always warm"]
    Render["render<br/>PyMuPDF"]
    Readers["homr, in parallel per line<br/>pages.py staff check first"]
  end

  UI -->|"calls"| Core
  UI -->|"calls"| IO
  IO -->|"typed values in"| Core
  OmrClient -->|"PDF or PNG lines"| Web
  Web --> Render --> Readers
  Readers -->|"MusicXML per line"| Web
  Web -->|"MusicXML, polled by job id"| OmrClient
  Audio -->|"samples from public"| UI
  Lib <-->|"saved scores, settings"| UI
```

| Layer | Folders | Rule that keeps it clean |
|-------|---------|--------------------------|
| UI screens | `src/ui` | React only. It shows state and passes events down. It holds no scoring or fingering rules. |
| Core logic | `src/core` | Pure functions with no I/O, clock, network or globals. Every rule is covered by property tests. |
| Browser I/O and storage | `src/io` | Thin adapters for audio, the score reader and saved scores. They call into core and hold no domain rules. |
| Score-reading service | `services/omr` | Reads images and keeps nothing. Input is checked at the edge and errors use one structured envelope. |

## 🧭 User journeys

A first-time visitor learns a demo piece. Labels are the real screen and button names.

```mermaid
flowchart LR
  A["Home: Measure your hand"] --> B["Hand size: calibrate with<br/>a credit card, pick Small, Medium or Large"]
  B --> C["Practise: Pick a piece"]
  C --> D["Layer 1: Tune + held bass"]
  D --> E["Listen button"]
  E --> F["Play on the keyboard"]
  F --> G["How it went: report"]
  G --> H["Next layer, or<br/>Slow down 10% and review"]
  H --> D
```

A learner brings a printed score.

```mermaid
flowchart LR
  A["Practise: Upload a PDF"] --> B["Select whole lines, or<br/>Select whole page"]
  B --> C{"Staff detector<br/>finds five lines?"}
  C -->|"no"| X["Message: does not look<br/>like sheet music, nothing uploaded"]
  C -->|"yes"| D["Read selections button:<br/>score reader reads each line"]
  D --> E["Saved under Your scores<br/>in this browser"]
  E --> F["Practice: layer, hands, bars,<br/>fingering"]
  F --> G["Export: Print or save as PDF,<br/>Download MusicXML"]
```

A laptop keyboard that cannot register enough keys.

```mermaid
flowchart LR
  A["Keyboard check"] --> B["Hold keys: Most at once"]
  B --> C["What you can play<br/>on this keyboard"]
  C --> D["Practise shows a Needs warning<br/>for a layer or passage"]
  D --> E["Play on the keyboard"]
  E --> F["How it went: note that misses<br/>may be the keyboard"]
```

The homr and Audiveris comparison, and why only homr is used: [`docs/omr-comparison.md`](docs/omr-comparison.md).

## 🧰 Tech stack

| Layer | Technology | Used for |
|---|---|---|
| App | React 19, TypeScript 7, Vite 8 | Single-page app, no backend of its own |
| Look | Space Grotesk and JetBrains Mono (bundled, no font requests) | Dark theme with the score on ivory paper |
| Notation | OpenSheetMusicDisplay 3 | Drawing the score, the cursor, grey and highlighted notes, fingering, printing |
| PDF | pdf.js (pdfjs-dist 6) | Page previews, cropping selected lines at 300 dpi |
| Sound | Web Audio API, Salamander Grand Piano samples | Listening with a real piano sound, scheduled ahead for steady timing |
| Storage | IndexedDB, localStorage | Saved scores and finger changes, settings and keyboard profile |
| Score reading | homr 0.7.1 (ONNX), PyMuPDF, FastAPI, Python 3.11 | Optical music recognition and PDF rendering. |
| Compute | Modal | One container per line in parallel; web endpoint always warm; readers warm 20 minutes after use |
| Hosting | Cloudflare Pages | Static site at rubatone.pages.dev |
| Testing | Vitest, fast-check, pytest, Hypothesis, Playwright | Unit and property tests in both languages; browser checks |
| Built with | Kiro: specs, bugfix specs, steering, hooks, custom agents, MCP | See [How Kiro built Rubatone](#how-kiro-built-rubatone) |

## 💻 Run it locally

Needs Node 20 or later (tested on Node 24). The app uses the deployed score-reading service, so nothing else is needed to try uploads.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # vitest + fast-check property tests
npm run typecheck
```

## 🔌 How the app reaches the score-reading service

Cloudflare Pages only serves the static files (`dist/`). There is **no server code and no secret on Cloudflare**, and no Modal key anywhere in the app. The browser calls the Modal web endpoint directly:

1. The endpoint's public address is the default in [`src/io/omr.ts`](src/io/omr.ts) (override it with `VITE_OMR_URL`). Modal prints that address when you run `modal deploy`.
2. The service only answers browsers on `localhost` and `*.rubatone.pages.dev` (`ALLOWED_ORIGINS` in `services/omr/app.py`), caps request sizes, and limits jobs per day and per address, so the open URL cannot be used to run up the bill.
3. Your Modal login (`modal token new`) stays on your machine and is used only by `modal deploy`. The deployed service needs no credentials of its own.

## ☁️ Deploy the app (Cloudflare Pages)

```bash
npx wrangler login   # once
npm run deploy:web   # builds, then uploads dist/ to the Pages project "rubatone"
```

The first deploy to a new account needs the project created first: `npx wrangler pages project create rubatone --production-branch main` (newer wrangler versions may ask for `--force` to create a classic Pages project). The site is served at `https://rubatone.pages.dev`.

## 🎼 Run your own score-reading service (Modal)

Needs Python 3.11 or later and a Modal account.

```bash
pip install modal pytest hypothesis pymupdf   # modal deploys; the rest run the service tests
modal token new                              # once
npm run deploy:omr                           # modal deploy services/omr/app.py
READER_WARM=1 modal deploy services/omr/app.py   # optional: keep one reader warm (about $0.13 an hour; redeploy without it afterwards)
echo "VITE_OMR_URL=https://<your-workspace>--rubatone-omr-web.modal.run" > .env.local
cd services/omr && python -m pytest          # service tests (pytest + hypothesis)
```

The service accepts uploads only from `localhost` and `*.rubatone.pages.dev`. If you deploy the app under another name, add its address to `ALLOWED_ORIGINS` in `services/omr/app.py`. The web endpoint is always warm (about $5 a month); readers start on demand and stay warm for 20 minutes after use. Each line is read by homr. We also tried a second reader, Audiveris, beside it and measured both against the PDF itself; neither was better, so the service uses homr alone ([`docs/omr-comparison.md`](docs/omr-comparison.md)). The service also refuses images with no five-line staff, and caps jobs per day and per address.

## 📁 Project layout

```
src/core/      pure domain logic, no I/O: score parser, bar repair, layers, fingering, judge, report, notation, crop, staff detection, key combinations
src/io/        browser I/O: audio sampler, OMR client, example pieces, saved scores (IndexedDB)
src/ui/        React screens: practice, game, report, hand size, keyboard check, PDF picker
services/omr/  Modal service: PDF or line images in, MusicXML out (FastAPI + homr)
tests/         unit and property tests; tests/fixtures holds machine-read scores, non-music PDFs and the shared staff-detector cases
public/        demo pieces and piano samples, with attribution files
.kiro/         steering, specs, bugfix specs, hooks, custom agents, skill, MCP settings
docs/          Kiro ledger (kiro.md), bug log (bugs.md), Kiro's review and QA reports (reviews/)
```

## 📜 License

The project code is MIT licensed (see [`LICENSE`](LICENSE)). Some bundled assets have their own licences, which the MIT licence does not cover:

| Asset | Author / source | Licence | Details |
|-------|-----------------|---------|---------|
| Rubatone source code | This project | MIT | [`LICENSE`](LICENSE) |
| Minuet in G, bars 1-8 (`public/examples/minuet_in_g.musicxml`) | Mutopia Project piece 75, maintained by Allen Garvin | Public domain | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Moonlight Sonata, bars 1-6 (`public/examples/moonlight_sonata_mvt1.musicxml`) | Mutopia Project piece 276, typeset by Stewart Holmes | CC BY-SA 2.5 | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Chopin Nocturne Op. 9 No. 2, bars 1-4 (`public/examples/chopin_nocturne_op9_2.musicxml`) | Mutopia Project piece 1590 (source G. Schirmer 1881) | CC BY-SA 3.0 | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Clair de Lune, bars 1-5 (`public/examples/clair_de_lune.musicxml`) | Mutopia Project piece 1778, typeset by Keith OHara | Public domain | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Salamander Grand Piano V3 samples (`public/samples/piano/`) | Alexander Holm | CC BY 3.0 | [`public/samples/piano/ATTRIBUTION.md`](public/samples/piano/ATTRIBUTION.md) |
| Space Grotesk typeface (bundled via npm) | Florian Karsten | SIL Open Font License 1.1 | [github.com/floriankarsten/space-grotesk](https://github.com/floriankarsten/space-grotesk) |
| JetBrains Mono typeface (bundled via npm) | JetBrains | SIL Open Font License 1.1 | [github.com/JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) |

The ShareAlike conditions of the Moonlight and Nocturne files apply to those files only.
