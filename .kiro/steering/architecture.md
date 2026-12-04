---
inclusion: always
---

# Architecture and Operating Rules

## Secrets and environment
- Read `.env.example` for env var names. Never read `.env`, and never create it.
- Never run `env`, `printenv`, or `echo $SECRET` (or any expansion that prints a secret value).
- Secrets live in the environment or a vault. Never in code, logs, specs, or steering.
- MCP config references secrets as `${ENV_VAR}` placeholders only.

## Code structure
- Pure domain logic (no I/O, clock, network, or globals) lives in its own modules.
- I/O, UI, CLI, and network adapters live in separate modules that call into the domain layer.
- Each parallel wave owns its own files or directories so waves never edit the same file.
- Shared types and contracts live in one place. Change them in a dedicated wave, not mid-wave.

## Process safety
- Respect `DO_NOT_TRACK=1` and `CI=true`. Set both when running tools that may prompt or send telemetry.
- Wrap every long-running process, server, or remote job (`modal`, `ssh`, `docker`, dev servers)
  in an explicit `timeout N ...`, or start it detached with `nohup ... > logs/<name>.log 2>&1 &`
  and record the PID. A turn must never block on a process that does not exit.
- Stop background jobs by recorded PID (`kill <pid>`). Never use `pkill -9`.
- Never kill the parent shell or the agent process.
- Use non-interactive flags (`-y`, `--no-input`, `-o BatchMode=yes` for ssh).

## Workflow loop
1. Interview: ask discovery questions in batches until the goal is about 70% clear.
2. Implement in waves, autonomously. State assumptions instead of stalling.
3. Automerge a wave only after its behavioral checks (and required PBTs) pass.
4. End every wave with a Handoff Report (use the `wave-handoff` skill) with these sections:
   - Built
   - Visual/Behavioral Test Steps
   - Surprises
   - Decisions Needed
   - Lesson Outcome Attribution

## Git hygiene
- `.kiro/` is tracked. Never add it to `.gitignore` or `.kiroignore`.
- Only `.kiro/settings/mcp.local.json` is local and ignored.
