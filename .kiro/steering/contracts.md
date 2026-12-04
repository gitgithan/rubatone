---
inclusion: fileMatch
fileMatchPattern: "src/**"
---

# Contracts at Boundaries

- Validate all data crossing a trust boundary (HTTP, CLI args, files, env, LLM output, third-party responses)
  with a typed schema (`pydantic` in Python, `zod` in TS). Parse once at the edge and pass typed values inward.
- Return and log errors as a structured envelope, never a bare string or raw stack trace:
  `{ "error": { "code": "<STABLE_CODE>", "message": "<human text>", "details": {}, "retryable": false } }`
- Error codes are stable identifiers defined in the shared contracts module.
- Never invent fields for external APIs (Modal, Vultr, GitHub, MCP servers). Use only fields from
  official docs, an OpenAPI spec, or a recorded real response. If unsure, check the docs or ask,
  and mark the field `# UNVERIFIED` until confirmed.
- Tolerate unknown fields from external APIs. Fail closed on missing required fields.
- Never include secrets in error details or logs.
