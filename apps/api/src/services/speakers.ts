import { and, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { meetingNotes, meetings, speakers } from "../db/schema.js";
import type { MeetingNotes } from "../lib/notes-schema.js";

/** Swaps one person's name for another wherever the notes mention it, as a whole word. */
export function renameInNotes(notes: MeetingNotes, from: string, to: string): MeetingNotes {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const name = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "gu");
  const swap = (text: string) => text.replace(name, () => to);
  return {
    title: swap(notes.title),
    tldr: swap(notes.tldr),
    summary: swap(notes.summary),
    topics: notes.topics.map((t) => ({ ...t, title: swap(t.title), summary: swap(t.summary) })),
    keyPoints: notes.keyPoints.map(swap),
    decisions: notes.decisions.map((d) => ({
      text: swap(d.text),
      speaker: d.speaker && swap(d.speaker),
    })),
    actionItems: notes.actionItems.map((a) => ({
      ...a,
      text: swap(a.text),
      owner: a.owner && swap(a.owner),
    })),
    openQuestions: notes.openQuestions.map(swap),
  };
}

/**
 * Names a speaker and carries the name into the notes. `rewrite` is true when two speakers shared
 * the old name: the notes can't tell them apart, so they have to be written again.
 */
export async function renameSpeaker(meetingId: string, label: string, displayName: string) {
  return db().transaction(async (tx) => {
    // Locked, so naming two people quickly can't lose one of the names.
    const [row] = await tx
      .select({ data: meetingNotes.data })
      .from(meetingNotes)
      .where(eq(meetingNotes.meetingId, meetingId))
      .for("update");
    const everyone = await tx.select().from(speakers).where(eq(speakers.meetingId, meetingId));
    const speaker = everyone.find((s) => s.label === label);
    if (!speaker) return null;
    const from = speaker.displayName;
    if (from === displayName) return { label, displayName, rewrite: false };

    await tx
      .update(speakers)
      .set({ displayName })
      .where(and(eq(speakers.meetingId, meetingId), eq(speakers.label, label)));
    if (!row) return { label, displayName, rewrite: false };

    const rewrite = everyone.some((s) => s.label !== label && s.displayName === from);
    if (rewrite) {
      await tx
        .update(meetings)
        .set({ status: "structuring", error: null })
        .where(eq(meetings.id, meetingId));
    } else {
      await tx
        .update(meetingNotes)
        .set({ data: renameInNotes(row.data, from, displayName) })
        .where(eq(meetingNotes.meetingId, meetingId));
    }
    return { label, displayName, rewrite };
  });
}
