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
The project code is MIT licensed (see [`LICENSE`](LICENSE)). Some bundled assets have their own licences, which the MIT licence does not cover:

| Asset | Author / source | Licence | Details |
|-------|-----------------|---------|---------|
| Rubatone source code | This project | MIT | [`LICENSE`](LICENSE) |
| Ode to Joy arrangement (`public/examples/ode_to_joy.musicxml`) | Our arrangement of a public-domain melody by L. van Beethoven | MIT | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Moonlight Sonata, bars 1-6 (`public/examples/moonlight_sonata_mvt1.musicxml`) | Mutopia Project piece 276, typeset by Stewart Holmes | CC BY-SA 2.5 | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Clair de Lune, bars 1-5 (`public/examples/clair_de_lune.musicxml`) | Mutopia Project piece 1778, typeset by Keith OHara | Public domain | [`public/examples/ATTRIBUTION.md`](public/examples/ATTRIBUTION.md) |
| Salamander Grand Piano V3 samples (`public/samples/piano/`) | Alexander Holm | CC BY 3.0 | [`public/samples/piano/ATTRIBUTION.md`](public/samples/piano/ATTRIBUTION.md) |

The ShareAlike condition of the Moonlight file applies to that file only. The app also lists these credits at `#/credits`.
