import type { MeetingStatus } from "@dictai/api-client";

export function formatDuration(ms: number | null | undefined): string {
  if (!ms) return "—";
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return "<1 min";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}h ${m}m` : `${m} min`;
}

export function formatTimestamp(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
}

export const PROCESSING: MeetingStatus[] = [
  "recording",
  "uploading",
  "queued",
  "transcribing",
  "structuring",
];
export const isProcessing = (s: MeetingStatus) => PROCESSING.includes(s);

export const STATUS_LABEL: Record<MeetingStatus, string> = {
  recording: "Recording",
  uploading: "Uploading",
  queued: "Queued",
  transcribing: "Transcribing",
  structuring: "Writing notes",
  ready: "Ready",
  failed: "Failed",
};

/** Errors thrown by the generated client are the API's `{ error }` body. */
export function errorMessage(err: unknown): string {
  if (err && typeof err === "object" && "error" in err && typeof err.error === "string") {
    return err.error;
  }
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}

export function isUnauthorized(err: unknown): boolean {
  return !!err && typeof err === "object" && "error" in err && err.error === "Unauthorized";
}
