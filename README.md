# Rubatone

> Learn a piano piece on the computer keyboard you already have, with fingering that fits your hand and notes added layer by layer.

**Try it:** https://rubatone.pages.dev

## What it does

1. **Read a score.** Pick a demo piece, or upload a printed PDF. The app shows the pages; you drag over the lines you want, and each line is read by optical music recognition ([homr](https://github.com/liebharc/homr)) in its own container on [Modal](https://modal.com), all at the same time. Files that are not sheet music (text, photos, lined paper) are refused before anything is uploaded. A finished reading is saved in your browser, so opening the same PDF and lines again needs no upload.
2. **Learn in layers.** The same piece at four levels: tune plus held bass (about Grade 1), tune plus bass line (Grade 2), up to three notes per hand (Grade 3+), and the full score. Notes outside the layer stay on the sheet in grey, and the notes each layer adds are highlighted and listed by bar. Listen plays the current layer; switching layers or moving the tempo slider (30% to 200%) changes playback at once, and clicking anywhere on the sheet or the piano roll plays from there. Export prints (or saves as PDF) the version you are practising, with its fingering, or downloads it as MusicXML for MuseScore and other notation programs.
3. **Fingering for your hand.** Measure your hand against a credit card and real-size piano keys on screen. Fingering is computed once on the full score for a small, medium or large hand, so a note keeps its finger in every layer. Hard passages are flagged before you play; click a flag to mark its bar on both the sheet and the piano roll. You can override any finger (saved with your uploaded scores) and compare small and large hands.
4. **Play it.** Falling notes on nine keys: `A S D F` for left-hand fingers 5-2, `J K L ;` for right-hand fingers 2-5, and Space for both thumbs. Held notes must be held. The sheet music scrolls above the lanes, and the other hand can play along automatically.
5. **See how it went.** Timing per bar (early, late, hurried, dragged), accuracy, and at most three suggestions for what to practise next.

Many laptop keyboards cannot register every combination of keys held together. The keyboard check (`#/keys`) records which combinations yours registers, the practice screen warns when a passage needs more, and the report says when misses may be the keyboard rather than you.

| Demo piece | Era | Level | Excerpt |
|---|---|---|---|
| Minuet in G (BWV Anh. 114) | Baroque | Easy | bars 1-8 |
| Moonlight Sonata, 1st movement | Classical | Middle | bars 1-6 |
| Chopin Nocturne Op. 9 No. 2 | Romantic | Middle-harder | bars 1-4 |
| Clair de Lune | 20th century (1905) | Harder | bars 1-5 |
| Octave Climb | Hand-size demo | Easy | 8 bars of octaves: a small hand plays 1-5 throughout, a large hand switches to 1-4 on the F♯, G♯ and A♯ octaves |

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
