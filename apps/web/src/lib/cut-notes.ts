/**
 * The meeting whose notes stopped at the time limit in December 2026. Its owner is told once that
 * the full notes are there. Remove this file, and what uses it, in February 2027.
 */
export const CUT_MEETING_ID = "24cdd9d8-50d2-4814-a01c-6e0e694fc2a6";
const OPENED_KEY = "debrief:cut-notes-opened";

export const cutNotesOpened = () => localStorage.getItem(OPENED_KEY) === "1";

/** Call when any meeting's notes are on the screen. */
export function noteOpened(meetingId: string) {
  if (meetingId === CUT_MEETING_ID) localStorage.setItem(OPENED_KEY, "1");
}
