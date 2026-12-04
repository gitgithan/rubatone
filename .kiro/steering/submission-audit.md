---
inclusion: manual
---

# Submission Audit

Run this before submitting to Devpost. Report results as a checklist with evidence.

## 1. `.kiro/` completeness
- [ ] `.kiro/steering/` has `architecture`, `testing`, `contracts`, `submission-audit`, `lessons-learned`.
- [ ] `.kiro/hooks/*.json` parse and use `"version": "v1"`.
- [ ] `.kiro/agents/*.json` parse, use `permissions.rules`, and deny `fs_read` on `**/.env*`.
- [ ] `.kiro/skills/*/SKILL.md` have frontmatter with `name` and `description`.
- [ ] `.kiro/settings/mcp.json` parses, and secrets appear only as `${ENV_VAR}`.
- [ ] `.kiro/specs/` contains the specs actually used, including any `bugfix.md`.
- [ ] `lessons-learned.md` has rows with `Helped` and `Evidence` filled in.
- [ ] `.kiro/` is absent from `.gitignore` and `.kiroignore`, and `git ls-files .kiro` lists all of the above.

## 2. Zero secrets in tracked files
- Search tracked content only (`git ls-files`, `git grep`). Never read `.env`.
- `git grep -nE 'ghp_|github_pat_|AKIA[0-9A-Z]{16}|-----BEGIN|sk-[A-Za-z0-9]{20,}'` must return nothing.
- `git ls-files | grep -E '(^|/)\.env|\.pem$|\.key$'` must list only `.env.example`.
- `.env.example` values must all be blank.
- Before making the repo public, check history too: `git log -p | grep -nE '<same pattern>'`.

## 3. Rationale table (paste into README and Devpost)
Fill each row with a concrete bug or failure prevented and its evidence (lesson ID, test, commit, spec).
Pull rows from `lessons-learned.md` entries where `Helped` is `yes` or `partial`.

| Kiro feature | What we configured | Concrete bug prevented | Evidence |
|--------------|--------------------|------------------------|----------|
| Steering | | | |
| Hooks | | | |
| MCP | | | |
| Custom Agents | | | |
| Skills | | | |
| Specs | | | |
| PBTs | | | |
| Recursive Lesson Learning | | | |

## 4. Devpost requirements
- [ ] Category and any bonus categories named in the submission form.
- [ ] `LICENSE` (MIT) exists and GitHub shows it in the About section. Repo is public on GitHub.
- [ ] Demo video is under 3:00, public on YouTube, shows the app running, with no third-party trademarks or copyrighted music.
- [ ] Working app URL or test build, with instructions.
- [ ] Write-up covers hooks, specs vs vibe coding, steering, MCP, PBT, custom agents, and which Kiro apps (IDE, CLI, Web) were used.
- [ ] Re-read https://kiroween.devpost.com/rules for changes before submitting.
