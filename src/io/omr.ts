// Client for the OMR service (services/omr). Validates every response before use (see core/omrReply).
export const OMR_URL = (import.meta.env.VITE_OMR_URL as string | undefined) ?? "https://han-qi91--rubatone-omr-web.us-east.modal.run";

import type { AppError } from "../core/contracts";
import { checkPages, networkError, parseJobReply, parseSubmitReply, type OmrStatus } from "../core/omrReply";
import { parseMusicXML } from "../core/score";

export type OmrError = AppError;
export type { OmrStatus };

export async function submitPdf(file: File): Promise<string> {
  let status: number, body: unknown;
  try {
    // Raw PDF body: the service caps the stream as it reads it.
    const r = await fetch(`${OMR_URL}/`, { method: "POST", body: file, headers: { "content-type": "application/pdf" } });
    status = r.status;
    body = await r.json().catch(() => null);
  } catch {
    throw Object.assign(new Error(networkError().message), { omr: networkError() });
  }
  const v = parseSubmitReply(status, body);
  if ("error" in v) throw Object.assign(new Error(v.error.message), { omr: v.error });
  return v.job;
}

/** Send selected lines of music as PNG images (R12); each is read in its own container, in parallel. */
export async function submitImages(images: Blob[]): Promise<string> {
  let status: number, body: unknown;
  try {
    const form = new FormData();
    images.forEach((b, i) => form.append("image", b, `line-${i + 1}.png`));
    const r = await fetch(`${OMR_URL}/images`, { method: "POST", body: form });
    status = r.status;
    body = await r.json().catch(() => null);
  } catch {
    throw Object.assign(new Error(networkError().message), { omr: networkError() });
  }
  const v = parseSubmitReply(status, body);
  if ("error" in v) throw Object.assign(new Error(v.error.message), { omr: v.error });
  return v.job;
}

export async function pollJob(job: string): Promise<OmrStatus> {
  let status: number, body: unknown;
  try {
    const r = await fetch(`${OMR_URL}/jobs/${encodeURIComponent(job)}`);
    status = r.status;
    body = await r.json().catch(() => null);
  } catch {
    return { status: "error", error: networkError() };
  }
  return checkPages(parseJobReply(status, body), (xml) => parseMusicXML(xml));
}
