const MEET_CODE = /^\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:$|[/?#])/;

/** Returns the meeting code (abc-defg-hij) for a Google Meet call URL, else null. */
export function meetCodeFromUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname !== "meet.google.com") return null;
    return MEET_CODE.exec(u.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

export type MeetingInfo = {
  meetCode: string | null;
  title: string | null;
  participants: { name: string }[];
};
