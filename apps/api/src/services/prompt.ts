import { formatTimestamp } from "../lib/time.js";

export type PromptUtterance = { speaker: string; startMs: number; text: string };

export const NOTES_SYSTEM_PROMPT = `You are Debrief, an assistant that turns raw meeting transcripts into clear, faithful, structured meeting notes.
Rules:
- Use only information present in the transcript. Never invent names, numbers, dates or commitments.
- Refer to people by the speaker names used in the transcript.
- "title": a short descriptive meeting title (max 8 words).
- "tldr": one sentence. "summary": 1-3 short paragraphs.
- "topics": the main discussion segments in chronological order, with startSeconds/endSeconds taken from the [mm:ss] markers.
- "keyPoints": the most important facts or insights, each one sentence.
- "decisions": things the group agreed on. "speaker" is who proposed or confirmed it, or "" if unclear.
- "actionItems": concrete follow-ups. "owner" is the person responsible, or "" if not stated. "due" is the deadline as said (e.g. "Friday"), or "".
- "openQuestions": questions raised but not resolved.
- Empty arrays are fine when nothing applies. Write in the transcript's language.`;

export function renderTranscriptForPrompt(lines: PromptUtterance[]): string {
  return lines.map((u) => `[${formatTimestamp(u.startMs)}] ${u.speaker}: ${u.text}`).join("\n");
}
