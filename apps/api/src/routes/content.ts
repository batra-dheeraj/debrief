import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { asc, eq, sql } from "drizzle-orm";
import type { AppEnv } from "../context.js";
import { db } from "../db/client.js";
import { meetingNotes, meetings, speakers, transcripts, utterances } from "../db/schema.js";
import { enqueue } from "../jobs/queue.js";
import { track } from "../lib/analytics.js";
import { meetingToMarkdown } from "../lib/markdown.js";
import { ActionItemSchema, MeetingNotesSchema } from "../lib/notes-schema.js";
import { renameSpeaker } from "../services/speakers.js";
import { getOwnedMeeting } from "./helpers.js";
import {
  conflictResponse,
  errorResponses,
  IdParam,
  SpeakerSchema,
  security,
  TranscriptSchema,
  withoutNul,
} from "./schemas.js";

const NotesResponseSchema = z
  .object({ notes: MeetingNotesSchema, model: z.string(), updatedAt: z.iso.datetime() })
  .openapi("NotesResponse");

const OpenActionItemListSchema = z
  .object({
    items: z.array(ActionItemSchema.extend({ meetingId: z.uuid(), meetingTitle: z.string() })),
  })
  .openapi("OpenActionItemList");

const openActionItemsRoute = createRoute({
  method: "get",
  path: "/action-items",
  operationId: "listOpenActionItems",
  tags: ["Notes"],
  summary: "List what is still to do across all meetings, newest meeting first (up to 100)",
  security,
  responses: {
    200: {
      description: "Open action items",
      content: { "application/json": { schema: OpenActionItemListSchema } },
    },
    ...errorResponses,
  },
});

const transcriptRoute = createRoute({
  method: "get",
  path: "/meetings/{id}/transcript",
  operationId: "getTranscript",
  tags: ["Transcript"],
  summary: "Get the speaker-labelled transcript",
  security,
  request: { params: IdParam },
  responses: {
    200: {
      description: "Transcript",
      content: { "application/json": { schema: TranscriptSchema } },
    },
    ...errorResponses,
  },
});

const renameSpeakerRoute = createRoute({
  method: "patch",
  path: "/meetings/{id}/speakers/{label}",
  operationId: "renameSpeaker",
  tags: ["Transcript"],
  summary: "Give a diarized speaker (e.g. 'A') a display name",
  security,
  request: {
    params: IdParam.extend({
      label: z
        .string()
        .min(1)
        .max(8)
        .openapi({ param: { name: "label", in: "path" } }),
    }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            displayName: z.string().overwrite(withoutNul).trim().min(1).max(100),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Speaker", content: { "application/json": { schema: SpeakerSchema } } },
    ...errorResponses,
  },
});

const notesRoute = createRoute({
  method: "get",
  path: "/meetings/{id}/notes",
  operationId: "getNotes",
  tags: ["Notes"],
  summary: "Get the structured meeting notes",
  security,
  request: { params: IdParam },
  responses: {
    200: { description: "Notes", content: { "application/json": { schema: NotesResponseSchema } } },
    ...errorResponses,
  },
});

const regenerateRoute = createRoute({
  method: "post",
  path: "/meetings/{id}/notes/regenerate",
  operationId: "regenerateNotes",
  tags: ["Notes"],
  summary: "Re-run the LLM structuring step (e.g. after renaming speakers)",
  security,
  request: { params: IdParam },
  responses: {
    202: { description: "Queued" },
    ...errorResponses,
    ...conflictResponse,
  },
});

const actionItemRoute = createRoute({
  method: "patch",
  path: "/meetings/{id}/action-items/{itemId}",
  operationId: "updateActionItem",
  tags: ["Notes"],
  summary: "Mark an action item done or not done",
  security,
  request: {
    params: IdParam.extend({
      itemId: z.string().openapi({ param: { name: "itemId", in: "path" } }),
    }),
    body: {
      required: true,
      content: { "application/json": { schema: z.object({ done: z.boolean() }) } },
    },
  },
  responses: {
    200: {
      description: "Action item",
      content: { "application/json": { schema: ActionItemSchema } },
    },
    ...errorResponses,
  },
});

const exportRoute = createRoute({
  method: "get",
  path: "/meetings/{id}/export",
  operationId: "exportMeeting",
  tags: ["Notes"],
  summary: "Export notes and transcript",
  security,
  request: { params: IdParam, query: z.object({ format: z.enum(["md"]).default("md") }) },
  responses: {
    200: { description: "Markdown document", content: { "text/markdown": { schema: z.string() } } },
    ...errorResponses,
  },
});

async function loadLines(meetingId: string) {
  const [rows, spk] = await Promise.all([
    db()
      .select()
      .from(utterances)
      .where(eq(utterances.meetingId, meetingId))
      .orderBy(asc(utterances.seq)),
    db().select().from(speakers).where(eq(speakers.meetingId, meetingId)),
  ]);
  return { rows, spk };
}

export const contentRoutes = new OpenAPIHono<AppEnv>()
  .openapi(transcriptRoute, async (c) => {
    const { id } = c.req.valid("param");
    await getOwnedMeeting(c.get("userId"), id);
    const [t] = await db().select().from(transcripts).where(eq(transcripts.meetingId, id));
    if (!t?.completedAt) return c.json({ error: "Transcript not ready" }, 404);
    const { rows, spk } = await loadLines(id);
    return c.json(
      {
        language: t.language,
        confidence: t.confidence,
        speechModel: t.speechModel,
        speakers: spk
          .map((s) => ({ label: s.label, displayName: s.displayName }))
          .sort((a, b) => a.label.localeCompare(b.label)),
        utterances: rows.map((u) => ({
          id: u.id,
          speakerLabel: u.speakerLabel,
          startMs: u.startMs,
          endMs: u.endMs,
          text: u.text,
        })),
      },
      200,
    );
  })
  .openapi(renameSpeakerRoute, async (c) => {
    const { id, label } = c.req.valid("param");
    const { displayName } = c.req.valid("json");
    await getOwnedMeeting(c.get("userId"), id);
    const s = await renameSpeaker(id, label, displayName);
    if (!s) return c.json({ error: "Speaker not found" }, 404);
    if (s.rewrite) await enqueue("structure", { meetingId: id });
    return c.json({ label: s.label, displayName: s.displayName }, 200);
  })
  .openapi(notesRoute, async (c) => {
    const { id } = c.req.valid("param");
    await getOwnedMeeting(c.get("userId"), id);
    const [n] = await db().select().from(meetingNotes).where(eq(meetingNotes.meetingId, id));
    if (!n) return c.json({ error: "Notes not ready" }, 404);
    return c.json({ notes: n.data, model: n.model, updatedAt: n.updatedAt.toISOString() }, 200);
  })
  .openapi(regenerateRoute, async (c) => {
    const { id } = c.req.valid("param");
    const m = await getOwnedMeeting(c.get("userId"), id);
    const [t] = await db().select().from(transcripts).where(eq(transcripts.meetingId, id));
    if (!t?.completedAt || m.status === "structuring") {
      return c.json(
        { error: "Transcript is not ready, or notes are already being generated" },
        409,
      );
    }
    await db()
      .update(meetings)
      .set({ status: "structuring", error: null })
      .where(eq(meetings.id, id));
    await enqueue("structure", { meetingId: id });
    return c.body(null, 202);
  })
  .openapi(openActionItemsRoute, async (c) => {
    const result = await db().execute<{
      meeting_id: string;
      meeting_title: string;
      item: z.infer<typeof ActionItemSchema>;
    }>(sql`
      select m.id as meeting_id, m.title as meeting_title, ai.item
      from meetings m
      join meeting_notes n on n.meeting_id = m.id
      cross join lateral jsonb_array_elements(n.data->'actionItems')
        with ordinality as ai(item, position)
      where m.user_id = ${c.get("userId")} and (ai.item->>'done')::boolean = false
      order by m.started_at desc, m.id, ai.position
      limit 100
    `);
    const items = result.rows.map((r) => ({
      ...r.item,
      meetingId: r.meeting_id,
      meetingTitle: r.meeting_title,
    }));
    return c.json({ items }, 200);
  })
  .openapi(actionItemRoute, async (c) => {
    const { id, itemId } = c.req.valid("param");
    const { done } = c.req.valid("json");
    await getOwnedMeeting(c.get("userId"), id);
    const updated = await db().transaction(async (tx) => {
      const [n] = await tx
        .select()
        .from(meetingNotes)
        .where(eq(meetingNotes.meetingId, id))
        .for("update");
      const item = n?.data.actionItems.find((a) => a.id === itemId);
      if (!n || !item) return null;
      item.done = done;
      await tx.update(meetingNotes).set({ data: n.data }).where(eq(meetingNotes.meetingId, id));
      return item;
    });
    if (!updated) return c.json({ error: "Action item not found" }, 404);
    if (done) track(c.get("userId"), "to-do ticked");
    return c.json(updated, 200);
  })
  .openapi(exportRoute, async (c) => {
    const { id } = c.req.valid("param");
    const m = await getOwnedMeeting(c.get("userId"), id);
    const [[n], { rows, spk }] = await Promise.all([
      db().select().from(meetingNotes).where(eq(meetingNotes.meetingId, id)),
      loadLines(id),
    ]);
    const names = new Map(spk.map((s) => [s.label, s.displayName]));
    const md = meetingToMarkdown({
      title: m.title,
      startedAt: m.startedAt,
      durationMs: m.durationMs,
      notes: n?.data ?? null,
      lines: rows.map((u) => ({
        speaker: names.get(u.speakerLabel) ?? `Speaker ${u.speakerLabel}`,
        startMs: u.startMs,
        text: u.text,
      })),
    });
    const filename = `${
      m.title
        .replace(/[^\w\- ]+/g, "")
        .trim()
        .slice(0, 80) || "meeting"
    }.md`;
    track(m.userId, "notes exported");
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return c.body(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
  });
