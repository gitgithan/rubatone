# Rubatone

> One-line pitch goes here.

## What it does
TBD after discovery interview.

## Quick start

```bash
cp .env.example .env   # fill in values locally; .env is git-ignored
# install and run commands go here
```

Required environment variables are listed in [`.env.example`](.env.example).

## Project layout

```
.kiro/
  steering/   project rules (architecture, testing, contracts, audit, lessons ledger)
  hooks/      post-save fast check, end-of-turn lessons audit
  agents/     pbt-verifier, contract-auditor
  skills/     wave-handoff
  settings/   mcp.json (secrets via ${ENV_VAR})
  specs/      feature and bugfix specs
src/          application code (pure domain logic separate from I/O/UI)
tests/        behavioral and property-based tests
```

## How We Used Kiro (Rationale & Evidence)

| Kiro feature | What we configured | Why | Concrete bug prevented | Evidence |
|--------------|--------------------|-----|------------------------|----------|
| Steering | `architecture`, `testing`, `contracts`, `submission-audit`, `lessons-learned` | TBD | TBD | TBD |
| Hooks | `post-save-fast-check`, `stop-wave-audit` | TBD | TBD | TBD |
| Custom Agents | `pbt-verifier`, `contract-auditor` | TBD | TBD | TBD |
| Skills | `wave-handoff` | TBD | TBD | TBD |
| MCP | `.kiro/settings/mcp.json` | TBD | TBD | TBD |
| Specs | `.kiro/specs/` | TBD | TBD | TBD |
| PBTs | `hypothesis` / `fast-check` | TBD | TBD | TBD |
| Recursive Lesson Learning | `lessons-learned.md` ledger | TBD | TBD | TBD |

## Team
TBD

## License
TBD
