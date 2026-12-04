# Bug log

Every defect found while building Rubatone: who or what found it, how, and where it stands. "Kiro" rows come from Kiro agents run with `kiro-cli`; their full reports are in [`reviews/`](reviews/). Bugfix specs live in [`.kiro/specs/`](../.kiro/specs/).

## Summary
| Found by | Bugs | Fixed | Mitigated | Open |
|---|---|---|---|---|
| Kiro `contract-auditor` (wave 1 review) | 18 | 11 | 2 | 5 |
| Kiro `pbt-verifier` (fingering properties) | 4 + 1 config | 4 + 1 config (fixed by Kiro) | | |
| Property tests (fast-check, hypothesis) | 5 | 5 | | |
| Live service tests | 2 | 2 | | |
| Kiro `contract-auditor` (wave 2 review) | 14 | 8 (fixed by Kiro) | 1 (OMR reply) | 5 |
| User testing | 4 | 4 | | |
| Code reading | 1 | 1 | | |

## Found by Kiro agents
| ID | Bug | How Kiro found it | Status | Evidence |
|---|---|---|---|---|
| F1 (high) | The deployed upload endpoint read the whole body before the size check, allowed any origin, and let anyone start paid jobs | `contract-auditor` static review of `services/omr` | Fixed: capped streaming read, origin allow-list, daily job caps. Verified live: 413 on 16 MB, foreign origin rejected | `docs/reviews/wave1-contract-auditor.md`, commit "OMR service hardening" |
| F3 | Error codes chosen by searching the message for "limit" | same | Fixed: typed upload errors with stable codes | `services/omr/pages.py`, `test_upload_error_codes_have_a_status` |
| F4 | No `details` in error envelope; no shared error contract in TypeScript | same | Fixed | `src/core/contracts.ts`, `tests/core/contracts.test.ts` |
| F5 | Internal exception text and homr output sent to clients | same | Fixed: fixed messages, details in server log only | `services/omr/app.py` |
| F2 | No page-size cap before rendering at 300 dpi | same | Fixed: dpi lowered to fit 40 MP, `PAGE_TOO_LARGE` below 100 dpi | `page_dpi`, property `test_page_dpi_keeps_pixels_under_cap_or_rejects` |
| F15 | Job id not validated; progress never deleted | same | Fixed | `GET /jobs/{id}` |
| F13 | No property test for upload validators, no HTTP-level test | same | Partly fixed: hypothesis property on arbitrary bytes; HTTP tested live, not in CI | `test_arbitrary_bytes_only_raise_upload_errors` |
| F8 | Chords over five notes per hand lose notes (no finger) | same; later confirmed by our transfer property on Chopin and by `pbt-verifier` P4 | Fixed by Kiro (T21): extra chord notes get the nearest outer finger and a stretch flag | `src/core/transfer`, P4 |
| F9 | An impossible finger override is silently ignored | same; confirmed by transfer property | Mitigated (the learner's choice wins); engine fix open | `tests/core/transfer.test.ts` |
| F6, F7 | Bar repair can mark a short bar "repaired"; under-full bars never repaired | same | Fixed by Kiro (bugfix spec `bar-repair`) | review report |
| F10 | Pickup bar may be placed at the start of a full bar | same | Fixed by Kiro (bugfix spec `bar-repair`) | review report |
| F11, F12, F14, F16, F18 | XML size cap; layer-1 property; unpinned service deps; timing test; workspace name in a tracked file | same | Open | review report |
| F17 | Triplet values missing from bar repair | same | Fixed by Kiro (bugfix spec `bar-repair`) | `.kiro/specs/bar-repair/bugfix.md` |
| P1 | A step up from finger 2 skips to 4 (user saw G4 after F4 get finger 5) | `pbt-verifier` property, counterexample traced by hand, then confirmed by running the test | Fixed by Kiro (T21) | `.kiro/specs/fingering-step-skip/bugfix.md` |
| P2 | Hand drifts out of five-finger position (C-E-D fingered 1-3-1) | `pbt-verifier` property | Fixed by Kiro (T21): five-finger window searched as one unit | `.kiro/specs/fingering-position-drift/bugfix.md` |
| P3 | Octave leap on the same finger not flagged (user saw C4 then C5 both thumb) | `pbt-verifier` property | Fixed by Kiro (T21) | `.kiro/specs/fingering-octave-shift/bugfix.md` |
| P4 | Example pieces have notes without a finger | `pbt-verifier` property | Fixed by Kiro (T21) | `tests/core/fingering-pbt.test.ts` |
| K1 | `pbt-verifier` profile: a catch-all write deny blocked its own allowed folders | The agent reported the block and refused to work around it | Fixed | lesson L-14 |

## Found by property tests
| Bug | Property that failed | Status | Evidence |
|---|---|---|---|
| Shared-Space thumb rule: a stray press 301 ms early scored 100, an honest one 166 ms early scored 83.8 | "moving a press further from its note never raises the score" | Fixed; shrunk case kept as a regression test | lesson L-13, `tests/core/judge.test.ts` |
| Notes in the Chopin layer 3 had no finger | "every note a layer keeps has the same finger as in the full score" | Mitigated (see F8) | `tests/core/transfer.test.ts` |
| An override was dropped inside a chord | "an override applies in every layer" | Mitigated (see F9) | same |
| Sheet music drew some notes twice when machine-read bars overlap | "every note is written once" | Fixed: bar windows follow actual bar starts | `tests/core/notation.test.ts` |
| A note tied over a barline was read as two notes | "a tied note split anywhere reads back as one note" | Fixed | `.kiro/specs/score-tie-across-barline/bugfix.md` |

## Found by live service tests
| Bug | How | Status | Evidence |
|---|---|---|---|
| Every upload rejected with "query.request: Field required" (postponed annotations hid FastAPI's `Request`) | First real POST to the served endpoint | Fixed | `.kiro/specs/omr-request-annotation/bugfix.md`, lesson L-12 |
| Long Modal calls from a laptop dropped ("Connection lost") and looked hung | Smoke run stalled twice with no containers | Fixed: job id plus polling | lesson L-11 |

## Found in code reading
| Bug | Cause | Status | Evidence |
|---|---|---|---|
| Settings (hand size, calibration) were never saved | Kiro's blocked-storage fix (6a94ddc) made `writeStored` call itself; its `catch` swallowed the stack overflow, and its property test covered only reading | Fixed: write goes to `localStorage`; new property writes then reads back every setting | `tests/core/settings.test.ts` |

## Found by user testing
| Report | Cause | Status |
|---|---|---|
| "It seems like it's all right hand" | Practice screen defaulted to the right hand only | Fixed: both hands by default (R11.2) |
| "Lower notes get higher fingers on the right hand" | Partly the left hand's correct mirror fingering; partly real engine defects | Real defects confirmed by Kiro as P1 and P3 |
| Fingering changed between layers, so learning did not transfer | Fingering was computed per layer | Fixed: computed once on the full score (R9.4) |
| "Moonlight bar 4, left-hand octave fingered 3-5: impossible" | Span model is linear in finger distance (`natural = REACH × fingers apart / 4`), so 2-5 or 3-5 is allowed to reach most of an octave; outer-finger span is only a soft cost | Fixed by Kiro: span table per finger pair, practical span a hard limit; properties P5-P7 failed first (bugfix spec `fingering-finger-span`) |

What Kiro did to fix each of these, with commits and test counts, is in the Kiro ledger: [`kiro.md`](kiro.md).
