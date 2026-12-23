import { z } from "@hono/zod-openapi";

/** The structured layout we store and serve for every meeting. */
export const ActionItemSchema = z
  .object({
    id: z.string(),
    text: z.string(),
    owner: z.string().nullable(),
    due: z
      .string()
      .nullable()
      .openapi({ description: "Free-text due date as said in the meeting" }),
    done: z.boolean(),
  })
  .openapi("ActionItem");

export const MeetingNotesSchema = z
  .object({
    title: z.string(),
    tldr: z.string(),
    summary: z.string(),
    topics: z.array(
      z.object({
        title: z.string(),
        summary: z.string(),
        startMs: z.number().int(),
        endMs: z.number().int(),
      }),
    ),
    keyPoints: z.array(z.string()),
    decisions: z.array(z.object({ text: z.string(), speaker: z.string().nullable() })),
    actionItems: z.array(ActionItemSchema),
    openQuestions: z.array(z.string()),
  })
  .openapi("MeetingNotes");

export type MeetingNotes = z.infer<typeof MeetingNotesSchema>;

/**
 * What we ask the LLM to return. Kept provider-portable per AssemblyAI LLM Gateway guidance:
 * every property required, no nullable/min/max/$ref; empty string means "unknown".
 */
export const LlmNotesSchema = z
  .object({
    title: z.string(),
    tldr: z.string(),
    summary: z.string(),
    topics: z.array(
      z
        .object({
          title: z.string(),
          summary: z.string(),
          startSeconds: z.number(),
          endSeconds: z.number(),
        })
        .strict(),
    ),
    keyPoints: z.array(z.string()),
    decisions: z.array(z.object({ text: z.string(), speaker: z.string() }).strict()),
    actionItems: z.array(
      z.object({ text: z.string(), owner: z.string(), due: z.string() }).strict(),
    ),
    openQuestions: z.array(z.string()),
  })
  .strict();

export type LlmNotes = z.infer<typeof LlmNotesSchema>;

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());

export function toMeetingNotes(llm: LlmNotes): MeetingNotes {
  return {
    title: llm.title,
    tldr: llm.tldr,
    summary: llm.summary,
    topics: llm.topics.map((t) => ({
      title: t.title,
      summary: t.summary,
      startMs: Math.max(0, Math.round(t.startSeconds * 1000)),
      endMs: Math.max(0, Math.round(t.endSeconds * 1000)),
    })),
    keyPoints: llm.keyPoints,
    decisions: llm.decisions.map((d) => ({ text: d.text, speaker: orNull(d.speaker) })),
    actionItems: llm.actionItems.map((a, i) => ({
      id: `ai_${i + 1}`,
      text: a.text,
      owner: orNull(a.owner),
      due: orNull(a.due),
      done: false,
    })),
    openQuestions: llm.openQuestions,
  };
}
