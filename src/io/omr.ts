// Client for the OMR service (services/omr). Validates every response before use.
export const OMR_URL = (import.meta.env.VITE_OMR_URL as string | undefined) ?? "https://han-qi91--rubatone-omr-web.us-east.modal.run";

export interface OmrError { code: string; message: string; retryable: boolean }
export type OmrStatus = { status: "running"; pages: number | null; done: number } | { status: "done"; pages: string[]; seconds: number } | { status: "error"; error: OmrError };

function asError(v: unknown): OmrError | null {
  const e = (v as { error?: Record<string, unknown> })?.error;
  return e && typeof e.code === "string" && typeof e.message === "string" ? { code: e.code, message: e.message, retryable: e.retryable === true } : null;
}

export async function submitPdf(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const r = await fetch(`${OMR_URL}/`, { method: "POST", body });
  const v: unknown = await r.json().catch(() => null);
  const err = asError(v);
  if (err) throw Object.assign(new Error(err.message), { omr: err });
  const job = (v as { job?: unknown })?.job;
  if (r.status !== 202 || typeof job !== "string") throw new Error(`Unexpected reply from the score reader (HTTP ${r.status}).`);
  return job;
}

export async function pollJob(job: string): Promise<OmrStatus> {
  const r = await fetch(`${OMR_URL}/jobs/${encodeURIComponent(job)}`);
  const v = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  const err = asError(v);
  if (err) return { status: "error", error: err };
  if (v?.status === "running") return { status: "running", pages: typeof v.pages === "number" ? v.pages : null, done: typeof v.done === "number" ? v.done : 0 };
  if (v?.status === "done" && Array.isArray(v.pages)) {
    const pages = v.pages.map((p) => (p as { musicxml?: unknown }).musicxml).filter((x): x is string => typeof x === "string");
    return { status: "done", pages, seconds: typeof v.seconds === "number" ? v.seconds : 0 };
  }
  return { status: "error", error: { code: "BAD_REPLY", message: `Unexpected reply from the score reader (HTTP ${r.status}).`, retryable: true } };
}
