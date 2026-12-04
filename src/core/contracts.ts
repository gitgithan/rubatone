// Shared error contract. Mirrors ERRORS in services/omr/app.py; keep both lists in step.
export const ERROR_CODES = [
  "NOT_PDF", "ENCRYPTED_PDF", "TOO_LARGE", "TOO_MANY_PAGES", "PAGE_TOO_LARGE", "RENDER_FAILED",
  "OMR_FAILED", "JOB_NOT_FOUND", "RATE_LIMITED", "NOT_PNG", "TOO_MANY_IMAGES", "IMAGE_TOO_SMALL", "NOT_SHEET_MUSIC",
  "BAD_REPLY", "NETWORK", "SCORE_PARSE",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface AppError { code: ErrorCode; message: string; details: Record<string, unknown>; retryable: boolean }

/** Parse an `{ error: {...} }` envelope from untrusted JSON. Unknown codes become BAD_REPLY. */
export function parseEnvelope(v: unknown): AppError | null {
  const e = (v as { error?: unknown } | null)?.error as Record<string, unknown> | undefined;
  if (!e || typeof e !== "object" || typeof e.code !== "string" || typeof e.message !== "string") return null;
  const code = (ERROR_CODES as readonly string[]).includes(e.code) ? (e.code as ErrorCode) : "BAD_REPLY";
  const details = e.details && typeof e.details === "object" ? (e.details as Record<string, unknown>) : {};
  return { code, message: e.message, details, retryable: e.retryable === true };
}
