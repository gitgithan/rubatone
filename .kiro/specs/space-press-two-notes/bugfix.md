# Bugfix: one Space press satisfied two thumb notes of the same hand

1. **Current behavior.** `judgeRun` never marked a Space press as used. Two thumb notes of one hand 300 ms apart or less both matched one press, so the second note got "late" credit (0.35) with no press. Repro: targets `Space` (L) at 1000 ms and 1200 ms, one press at 1000 ms: grades were `perfect, late`.
2. **Expected behavior.** A press serves only thumb notes struck together (starts within 30 ms of each other, as `Game.tsx` already does for playback). The second note is `missed`.
3. **Unchanged.** Both thumbs struck together share one press; a thumb note is never missed while the other hand's thumb holds Space (L-13 rule, now limited to a press that served the other hand).
4. **Root cause.** The `used` check was skipped for every Space target, and the holding fallback accepted any press that had served any thumb note, including the same hand's.
5. **Guard.** `tests/core/judge.test.ts`: the property "one Space press never satisfies two thumb notes of the same hand more than 30 ms apart" and a regression case (counterexample `[400,31,0,"L",false]`).
