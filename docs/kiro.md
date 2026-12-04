# How Kiro was used

This file collects every Kiro contribution to Rubatone and the evidence for it. Kiro's main roles were reviewer, debugger, test writer and fixer: it found defects, proved them with failing property tests, wrote the bugfix spec, then fixed the code. Every row links to a commit, a file or a run log.

Kiro was run headless with `kiro-cli chat --no-interactive`, using custom agents and the project's steering, hooks and MCP settings. Run logs are kept locally under `logs/kiro-*.log`. Reports that matter are saved verbatim in `docs/reviews/`.

## Kiro features in use

| Feature | Where | What it does here |
|---|---|---|
| Steering | `.kiro/steering/` | Hackathon rules, collaboration rules, testing rules, contracts, and the lessons-learned ledger. Every Kiro run reads them first. |
| Specs | `.kiro/specs/rubatone-core/` | Requirements R1-R12 (EARS style), design, and a task list by wave. User feedback was added as R9-R11 during the build. |
| Bugfix specs | `.kiro/specs/<bug>/bugfix.md` | Current, expected and unchanged behaviour, plus root cause, written before each fix. Kiro wrote 6 of the 9. |
| Custom agents | `.kiro/agents/contract-auditor.json`, `pbt-verifier.json` | A read-only reviewer that checks code against the spec and contracts, and a property-test writer that turns suspected bugs into failing tests. |
| Hooks | `.kiro/hooks/` | `post-save-fast-check` runs the fast tests on save. `stop-wave-audit` makes the agent update the lessons ledger at the end of a run. Kiro's fix runs report the hook prompting them, e.g. "I updated lessons-learned, which the hook asked for" (`logs/kiro-fingerfix.log`). |
| Skill | `.kiro/skills/wave-handoff` | Hand-off checklist between waves. |
| MCP | `.kiro/settings/mcp.json` | Playwright server, so Kiro can open the running app, click through it and screenshot it for visual QA. |

## Contributions

| # | Kiro agent | Task | What Kiro did | Result | Evidence |
|---|---|---|---|---|---|
| 1 | `contract-auditor` | Wave 1 review | Reviewed the code against the spec, contracts and steering. Found 18 issues (F1-F18), including an OMR upload with no size cap, missing CORS limits and bar-repair defects. | 11 fixed, 2 mitigated | `docs/reviews/wave1-contract-auditor.md`, commit e1e4e2f |
| 2 | `pbt-verifier` | Fingering engine properties | Wrote properties P1-P4 for the fingering engine and predicted four counterexamples by tracing the code. Running the tests confirmed all four: a step that skips a finger, the hand drifting out of position, an octave shift on one finger, and unfingered chord notes. Wrote three bugfix specs. | 4 real defects proved | `tests/core/fingering-pbt.test.ts`, `.kiro/specs/fingering-{step-skip,position-drift,octave-shift}/`, commit 83c1c2f |
| 3 | `pbt-verifier` | Its own agent profile | Found that its profile's catch-all `deny **` blocked writing tests, and that shell approval fails in headless runs. Proposed lessons L-14 and L-15. | Profile fixed | `.kiro/agents/pbt-verifier.json`, commit f688509 |
| 4 | default + steering | Fix the fingering engine (T21) | Fixed P1-P4 without changing a test. Root cause: a search that only compares neighbouring notes can't keep the hand in position. Kiro made a five-finger window one search step, added a finger-skip cost and fingered extra chord notes. Stress-checked 3000 random runs per property. | 78 → 86 passing, 0 failing | commits 0f45b9a, 93e16e5; lesson L-16 |
| 5 | default + steering | Bar repair (F6, F7, F10, F17) | Wrote the bugfix spec and 13 property tests, which fail on the old code, then fixed bar repair: exact unique fits only, under-full bars, pickup bars and triplet values. Reported honestly that F6 could not be reproduced by the generator. | 83 → 96 tests | `.kiro/specs/bar-repair/`, commits e894c83, d9a30a8; lesson L-17 |
| 6 | `contract-auditor` | Wave 2 review (T22) | Checked requirements coverage R1-R11 and audited licences. Found 14 issues. Top risk: the CC BY samples and the CC BY-SA Moonlight excerpt were not credited in the app, a disqualification risk. Also found a scoring bug where one Space press could count for two thumb notes. | 8 fixed, 1 mitigated | `docs/reviews/wave2-contract-auditor.md`, commit 6277b4b |
| 7 | default + steering | Fix its own wave 2 findings | Wrote a failing property for the Space-press bug, then fixed it. Also added a licence table and credits page, corrected the attributions after checking the Mutopia pages, validated the OMR reply, made settings survive blocked storage, and added an upload notice and blur handling. | 109 → 122 tests | `.kiro/specs/space-press-two-notes/`, commits 6a94ddc, d2e0116; lesson L-19 |
| 8 | default + steering | Impossible finger spans (user report: an octave on fingers 3-5) | Wrote the bugfix spec and properties P5-P7, which failed on the old engine (e.g. "octave 35+47 fingered 2-5"). Replaced the linear span model with a table of span limits for each finger pair, scaled by hand size, with the practical span as a hard limit. Tuned the weights against random input, not only the demo pieces. | 94 → 99 tests; octaves now 1-5, or 1-4 for a large hand | `.kiro/specs/fingering-finger-span/`, commits afb6fcd, d32a4e3; lesson L-18 |
| 9 | default + MCP | Visual QA of the running app | Opens the app through Playwright MCP, clicks through the pieces, layers and hand sizes, screenshots each view and reports pass or fail per requirement. | in progress | `docs/reviews/qa-visual-kiro.md`, `docs/showcase/qa/` |
| 10 | default + steering | PDF preview spec (R12) | Wrote the feature spec (requirements in EARS style, design, tasks) and R12. The picker was already partly built, so Kiro recorded what exists and planned only the gaps: a per-image size cap, progress for each image, an error code for an unreadable image, keyboard selection, and a privacy notice. It flagged two risks: the speed-up was unmeasured, and a line from mid-piece may come back with no time signature. It mapped every requirement to a test. | spec plus gap list | `.kiro/specs/pdf-preview/` |

## Lessons Kiro added to the ledger

`.kiro/steering/lessons-learned.md`, rows L-14 to L-19. They are binding on later runs, and later rows record when an earlier lesson prevented an error. For example, Kiro's finger-span run credits L-16 with stopping a change that would have made larger hands cost more.

## Bugs

Every defect, who found it and how it was fixed is in [`bugs.md`](bugs.md).
