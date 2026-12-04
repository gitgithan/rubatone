# Bugfix: OMR upload rejected with "query.request: Field required"

1. **Current behavior.** `POST /` with any body returned 422 `{"detail":[{"loc":["query","request"],"msg":"Field required"}]}`. Repro: `modal serve services/omr/app.py`, then `curl -X POST --data-binary hello <url>/`.
2. **Expected behavior.** A non-PDF returns 400 with the `NOT_PDF` error envelope. A PDF returns 202 with a job id.
3. **Unchanged behavior.** `GET /jobs/{id}` responses, the error envelope shape, and the page limits in `pages.py`.
4. **Root cause.** `from __future__ import annotations` turned `request: Request` into the string `"Request"`. FastAPI resolves annotation strings against module globals, but `Request` was imported inside `web()`, so FastAPI treated `request` as a required query parameter. Unit tests covered only `pages.py`, so the web layer was never exercised.
5. **Guard.** `services/omr/test_app_static.py::test_no_postponed_annotations`, plus a check that every error code used has an HTTP status.
