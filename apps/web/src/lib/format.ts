import type { MeetingStatus } from "@debrief/api-client";

export function formatDuration(ms: number | null | undefined): string {
  if (!ms) return "—";
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return "<1 min";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}h ${m}m` : `${m} min`;
}

export function formatWait(seconds: number | null): string {
  if (seconds === null) return "—";
  return seconds < 90 ? `${seconds} sec` : formatDuration(seconds * 1000);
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

const PROCESSING: MeetingStatus[] = [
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

const DAY = 86_400_000;
const daysAgo = (iso: string, now: Date) => {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(now) - day(new Date(iso))) / DAY);
};

/** The time for today and yesterday, the date for anything older. */
export function formatWhen(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (daysAgo(iso, now) <= 1) {
    return new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(date);
}

/** Splits meetings under headings: Today, Yesterday, Last 7 days, then by month. */
export function groupByDay<T extends { startedAt: string }>(items: T[], now = new Date()) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const ago = daysAgo(item.startedAt, now);
    const label =
      ago <= 0
        ? "Today"
        : ago === 1
          ? "Yesterday"
          : ago <= 7
            ? "Last 7 days"
            : new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(
                new Date(item.startedAt),
              );
    const group = groups.get(label);
    if (group) group.push(item);
    else groups.set(label, [item]);
  }
  return [...groups].map(([label, items]) => ({ label, items }));
}
