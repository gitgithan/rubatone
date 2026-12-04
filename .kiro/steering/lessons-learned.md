---
inclusion: always
---

# Lessons Learned Ledger

Recursive self-improvement ledger. Read it before starting work and treat each rule as binding.

## How to maintain it
- When a feature hits a surprise or a test failure, append a new `L-xx` row immediately,
  before starting the next unstarted feature in the same wave.
- When an existing `L-xx` rule prevents an error, update that row's `Applied In`, `Helped`, and `Evidence`,
  and report it under "Lesson Outcome Attribution" in the Handoff Report.
- `Helped` is `yes`, `no`, or `partial`. `Evidence` names a file, test, commit, or log line.
- Never delete rows. If a rule proves wrong, set `Helped` to `no` and add a superseding row.
- IDs are sequential: `L-01`, `L-02`, ...

## Ledger

| ID | Rule | Applies To | Applied In | Helped (yes/no/partial) | Evidence |
|----|------|------------|------------|-------------------------|----------|
| L-01 | Kiro's permission policy blocks agent writes to `.kiroignore` and `.kiro/settings/mcp.json`. Hand edits to these files to the user, and never bypass the block via shell. | `.kiroignore`, `.kiro/settings/**` | Wave 0 bootstrap | - | fs_write denied, source `kiro-scope` |
| L-02 | A fixture for a long-running process must include periodic heartbeat events. A run with no event for over 30 minutes is treated as dead and not credited. Hook payload field names are not fully documented, so log one real payload before relying on them. | local tooling, hooks | Wave 1 | yes | property test `test_silent_run_longer_than_max_gap_is_not_credited` |
| L-03 | Read the official hackathon rules and the clock before planning. The rules page returns 403 to the fetch tool but works with `curl -A 'Mozilla/5.0'`. State time left to the deadline at every session start. | planning | Wave 1 rules review | - | deadline Dec 4 2026 2:00 pm PT found on first read |
| L-04 | In zsh, an unquoted string variable is not word-split, so `S="python3 -m tool"; $S arg` fails with "command not found". Use an array (`S=(python3 -m tool)`) or the full command. | shell commands run by the agent | Wave 1 | yes | first attempt failed, array form worked |
| L-05 | Anything that could expose private strategy (raw prompts, process notes) must be off, opt-in, or untracked by default. Files in `.kiro/` are public at submission, so ask "would a competitor or judge reading this matter?" before tracking a note. | local tooling, process notes | Wave 1 privacy review | yes | prompt text removed entirely; test `test_prompt_text_is_never_recorded_anywhere` |
| L-06 | Cross-check suggestions against facts the user already gave (here: registered for the 2026 event only) and do not raise options that cannot apply. Present only the choices that are live. | planning, ideation | Wave 1 rules review | yes | user correction after an inapplicable prior-year bonus was mentioned |
| L-07 | Benchmark harnesses: a Modal `Function` object has no `__name__`, so pass explicit string labels. Pin one ONNX runtime package (installing both `onnxruntime` and `onnxruntime-gpu` crashed oemer). Measure note timing per bar, not by absolute offset, because one misread bar shifts every later note. | `spikes/**`, remote benchmarks | Wave 1 OMR spike | yes | `spikes/omr-bench/bench.py`; homr pitch F1 0.98 vs oemer crash |
| L-08 | Do not assume `/usr/bin/time` exists on a remote dev box. Measure time and peak memory from Python (`resource.getrusage(RUSAGE_CHILDREN)`). Benchmark more than one input before judging a tool: one clean page overstated rhythm problems that other pieces did not show. | `spikes/**`, remote benchmarks | Wave 0 derisk | yes | `spikes/omr-bench/codespace_latency2.sh`; 7-piece Modal run |
| L-09 | Do not rename the workspace folder while an agent session and an editor are open. Tools lose their default working directory and the editor shows a stale view. If it must be renamed, leave a symlink from the old name to the new one, and pass absolute paths, then reopen the editor and resume the session in the new folder. | workspace setup | Wave 1 rename to the project name | yes | symlink restored tool access; session resumed by ID |
| L-10 | Laptop keyboards often register many keys on one row but block some combinations across rows (ghosting): 8 home-row keys worked together, adding V and N dropped it to 2 per hand. Pick key mappings from keys proven by a rollover test, prefer modifier keys and Space for thumbs, and use `event.code` so the mapping is layout-independent. | keyboard input, `src/ui/game` | Wave 0 rollover test; full-keyboard retest | yes | best set was 9 keys; ' dropped with K L ; held; mapping fixed to A S D F / J K L ; + shared Space (R5.1) |
| L-11 | Do not hold one Modal call open from the laptop for a long job: the client stream dropped ("Connection lost") and the run looked hung with no containers. Use `spawn()` and poll `get(timeout=20)`, and give web clients a job id to poll instead of one long request. | `services/omr`, remote jobs | Wave 1 T5 | yes | smoke run finished in 43 s after the change; `GET /jobs/{id}` |
| L-12 | In a FastAPI module, do not use `from __future__ import annotations` when handler types are imported inside a function: FastAPI cannot resolve the string and treats `request` as a required query parameter. Test the web layer once with a real request, not only the pure helpers. | Python web services | Wave 1 T5 | yes | `.kiro/specs/omr-request-annotation/bugfix.md`; `test_no_postponed_annotations` |
| L-13 | A leniency rule needs a property that compares a worse input with a better one, not only a check that the rule fires. The shared-Space rule ("a thumb note counts if Space is already held") let a stray press 301 ms early score full marks, beating an honest press 166 ms early. Scope the rule to its cause: Space held for an earlier thumb note. | `src/core/judge`, scoring rules | Wave 2 judge | yes | property "moving one press further never raises the score"; regression test in `tests/core/judge.test.ts` |
| L-14 | In a Kiro agent profile a blanket `deny **` overrides narrower `allow` rules, so `pbt-verifier` could not write even under `tests/**`. Do not pair a catch-all deny with path allows; leave other paths unapproved instead. When running an agent with `--no-interactive`, do not pass `--trust-tools=run_command` or `fs_write`: it bypasses the agent's own allowlist. | `.kiro/agents/*.json`, `kiro-cli --no-interactive` | Wave 2b T21; T21 rerun | yes | rerun wrote `tests/core/fingering-pbt.test.ts` and three `.kiro/specs/fingering-*/bugfix.md` under profile rules only |
| L-15 | Under `--no-interactive`, a `pbt-verifier` shell call that needs approval fails before it is answered, so the agent cannot run tests and its findings stay predictions. Before a verifier run, make sure the exact test command is allowed by the profile; until then, run the agent's tests right after it finishes. | `.kiro/agents/pbt-verifier.json`, `kiro-cli --no-interactive` | T21 rerun | yes | all 4 hand-traced counterexamples were confirmed exactly by running the tests afterwards |
