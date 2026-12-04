---
inclusion: always
---

# Testing and Property-Based Tests

- Every feature needs behavioral tests that exercise real behavior through its public interface.
- Add Property-Based Tests alongside them for state transitions, parsers, serializers, and invariants.
  - Python: `hypothesis`. TypeScript: `fast-check`.
  - State the property in a comment (round-trip, idempotence, invariant preserved, no crash on arbitrary input).
  - Commit shrunk failing examples as explicit regression cases.
- Keep tests deterministic: pin `hypothesis`/`fast-check` settings in CI and keep network out of unit tests.
- Test pure domain logic directly. Test I/O adapters with fakes or recorded fixtures.
- A wave is not done until its tests pass. Never weaken or delete a test to make it pass.

## Bugfix Spec
When a non-trivial bug occurs (it escaped tests, took more than one fix attempt, or crosses modules),
write `.kiro/specs/<bug-name>/bugfix.md` before fixing it, containing:
1. Current behavior, with a minimal repro.
2. Expected behavior.
3. Unchanged behavior that must be preserved.
4. Root cause.
5. The test (ideally a property) that now guards it.

Then append a row to `lessons-learned.md`.
