---
name: wave-handoff
description: End-of-wave Handoff Report template and behavioral test checklist. Use at the end of every implementation wave, before automerge.
---

# Wave Handoff

Use this at the end of every wave. Complete the checklist first, then write the report.

## Behavioral test checklist
- [ ] All tests pass (`timeout 300 uv run pytest` or `timeout 300 npm test`). Paste the summary line.
- [ ] PBTs exist for every new state transition, parser, or invariant. List them.
- [ ] Each new feature was run end to end at least once (CLI, UI, or API), not only unit-tested.
- [ ] No background process from this wave is still running, or its PID and log path are listed.
- [ ] No secrets in the diff (`git diff --cached | grep -nE 'ghp_|github_pat_|AKIA|-----BEGIN'` is empty).
- [ ] `.kiro/steering/lessons-learned.md` is updated for every surprise and test failure in this wave.
- [ ] Waves did not edit the same files (or conflicts are listed under Surprises).

If any box is unchecked, do not automerge. Report it under Decisions Needed.

## Report template

```markdown
## Wave <N> Handoff: <short title>

### Built
- <feature>: <one line on what it does> (`path/to/file`)

### Visual/Behavioral Test Steps
1. Run `<exact command>`.
2. Do `<action>`.
3. Expect `<observable result>`.

Automated: <N passed, M failed> (`<command>`). PBTs: <list of property names>.

### Surprises
- <what happened, what was expected, how it was resolved> (lesson L-xx)

### Decisions Needed
- <question>? Options: A) ... B) ... Recommended: <A/B, why>. Default if no answer: <choice>.

### Lesson Outcome Attribution
| Lesson | Applied In | Helped (yes/no/partial) | Evidence |
|--------|------------|-------------------------|----------|
| L-xx | <file/feature> | yes | <test, commit, or log line> |
```

Write "None" for an empty section. Do not omit sections.
