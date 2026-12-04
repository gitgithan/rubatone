// Pure validation of replies from the OMR service. Unknown fields are tolerated; wrong shapes become an AppError.
import { parseEnvelope, type AppError } from "./contracts";

export type OmrStatus = { status: "running"; pages: number | null; done: number } | { status: "done"; pages: string[]; seconds: number } | { status: "error"; error: AppError };

export const appError = (code: AppError["code"], message: string, retryable = true, details: Record<string, unknown> = {}): AppError => ({ code, message, details, retryable });
export const networkError = (): AppError => appError("NETWORK", "Could not reach the score-reading service. Check your connection and try again.");
const badReply = (httpStatus: number): AppError => appError("BAD_REPLY", `Unexpected reply from the score reader (HTTP ${httpStatus}).`);

/** Reply to the upload: a job id on HTTP 202, otherwise an error. */
export function parseSubmitReply(httpStatus: number, v: unknown): { job: string } | { error: AppError } {
  const err = parseEnvelope(v);
  if (err) return { error: err };
  const job = (v as { job?: unknown } | null)?.job;
  if (httpStatus !== 202 || typeof job !== "string" || job === "") return { error: badReply(httpStatus) };
  return { job };
}

/** Reply to a job poll. A finished job needs at least one page, and every page needs a non-empty `musicxml` string. */
export function parseJobReply(httpStatus: number, v: unknown): OmrStatus {
  const err = parseEnvelope(v);
  if (err) return { status: "error", error: err };
  if (typeof v !== "object" || v === null) return { status: "error", error: badReply(httpStatus) };
  const r = v as Record<string, unknown>;
  if (r.status === "running") return { status: "running", pages: typeof r.pages === "number" ? r.pages : null, done: typeof r.done === "number" ? r.done : 0 };
  if (r.status === "done" && Array.isArray(r.pages) && r.pages.length > 0) {
    const pages = r.pages.map((p) => (typeof p === "object" && p !== null ? (p as { musicxml?: unknown }).musicxml : undefined));
    if (pages.every((x): x is string => typeof x === "string" && x.trim() !== "")) return { status: "done", pages, seconds: typeof r.seconds === "number" ? r.seconds : 0 };
  }
  return { status: "error", error: badReply(httpStatus) };
}

/** Check that every page parses as a score; the first failure becomes SCORE_PARSE. `parse` throws on bad input. */
export function checkPages(status: OmrStatus, parse: (xml: string) => unknown): OmrStatus {
  if (status.status !== "done") return status;
  for (const [i, xml] of status.pages.entries()) {
    try { parse(xml); } catch {
      return { status: "error", error: appError("SCORE_PARSE", `The score reader returned page ${i + 1} in a form we could not read.`, true, { page: i + 1 }) };
    }
  }
  return status;
}
