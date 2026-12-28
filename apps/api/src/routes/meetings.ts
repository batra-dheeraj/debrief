import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { and, desc, eq, ilike, inArray, lt, or, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../context.js";
import { db } from "../db/client.js";
import { meetingNotes, meetings, recordings, speakers, transcripts } from "../db/schema.js";
import { track } from "../lib/analytics.js";
import { deleteObject } from "../lib/storage.js";
import { assertHasTime, UsageLimitError } from "../services/usage.js";
import { getOwnedMeeting, iso } from "./helpers.js";
import {
  errorResponses,
  IdParam,
  MeetingListSchema,
  MeetingSchema,
  MeetingStatusSchema,
  ParticipantSchema,
  security,
  withoutNul,
} from "./schemas.js";

type MeetingRow = typeof meetings.$inferSelect;

/** Adds derived fields (speaker count, open action items, tl;dr) to meeting rows. */
export async function toMeetingDtos(rows: MeetingRow[]): Promise<z.infer<typeof MeetingSchema>[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [speakerCounts, notes] = await Promise.all([
    db()
      .select({ meetingId: speakers.meetingId, count: sql<number>`count(*)::int` })
      .from(speakers)
      .where(inArray(speakers.meetingId, ids))
      .groupBy(speakers.meetingId),
    db()
      .select({ meetingId: meetingNotes.meetingId, data: meetingNotes.data })
      .from(meetingNotes)
      .where(inArray(meetingNotes.meetingId, ids)),
  ]);
  const sc = new Map(speakerCounts.map((s) => [s.meetingId, s.count]));
  const nm = new Map(notes.map((n) => [n.meetingId, n.data]));
  return rows.map((m) => {
    const n = nm.get(m.id);
    return {
      id: m.id,
      title: m.title,
      meetCode: m.meetCode,
      status: m.status,
      error: m.error,
      participants: m.participants,
      startedAt: m.startedAt.toISOString(),
      endedAt: iso(m.endedAt),
      durationMs: m.durationMs,
      speakerCount: sc.get(m.id) ?? 0,
      openActionItems: n ? n.actionItems.filter((a) => !a.done).length : 0,
      tldr: n?.tldr ?? null,
      createdAt: m.createdAt.toISOString(),
    };
  });
}

const encodeCursor = (m: MeetingRow) =>
  Buffer.from(`${m.startedAt.toISOString()}|${m.id}`).toString("base64url");
const CursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
function decodeCursor(c: string) {
  const parts = Buffer.from(c, "base64url").toString().split("|");
  const { data } = CursorSchema.safeParse(parts);
  return data ? { startedAt: new Date(data[0]), id: data[1] } : null;
}

const listRoute = createRoute({
  method: "get",
  path: "/meetings",
  operationId: "listMeetings",
  tags: ["Meetings"],
  summary: "List meetings recorded by Debrief",
  security,
  request: {
    query: z.object({
      q: z.string().optional().openapi({ description: "Search titles and transcript text" }),
      status: MeetingStatusSchema.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
  },
  responses: {
    200: {
      description: "Meetings, newest first",
      content: { "application/json": { schema: MeetingListSchema } },
    },
    401: errorResponses[401],
  },
});

const createMeetingRoute = createRoute({
  method: "post",
  path: "/meetings",
  operationId: "createMeeting",
  tags: ["Meetings"],
  summary: "Start a meeting recording (called by the extension)",
  security,
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            // Cleaned last, so a title with nothing left gets the default one, not an error.
            title: z.string().min(1).max(300).overwrite(withoutNul).optional(),
            meetCode: z.string().max(64).overwrite(withoutNul).optional(),
            startedAt: z.iso.datetime().optional(),
            participants: z.array(ParticipantSchema).max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: "Created", content: { "application/json": { schema: MeetingSchema } } },
    401: errorResponses[401],
  },
});

const getRoute = createRoute({
  method: "get",
  path: "/meetings/{id}",
  operationId: "getMeeting",
  tags: ["Meetings"],
  summary: "Get a meeting",
  security,
  request: { params: IdParam },
  responses: {
    200: { description: "Meeting", content: { "application/json": { schema: MeetingSchema } } },
    ...errorResponses,
  },
});

const updateRoute = createRoute({
  method: "patch",
  path: "/meetings/{id}",
  operationId: "updateMeeting",
  tags: ["Meetings"],
  summary: "Update a meeting's title or participants",
  security,
  request: {
    params: IdParam,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            title: z.string().overwrite(withoutNul).trim().min(1).max(300).optional(),
            participants: z.array(ParticipantSchema).max(500).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Updated", content: { "application/json": { schema: MeetingSchema } } },
    ...errorResponses,
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: "/meetings/{id}",
  operationId: "deleteMeeting",
  tags: ["Meetings"],
  summary: "Delete a meeting, its transcript, notes and audio",
  security,
  request: { params: IdParam },
  responses: { 204: { description: "Deleted" }, ...errorResponses },
});

export const meetingRoutes = new OpenAPIHono<AppEnv>()
  .openapi(listRoute, async (c) => {
    const userId = c.get("userId");
    const { q, status, cursor, limit } = c.req.valid("query");
    const conds = [eq(meetings.userId, userId)];
    if (status) conds.push(eq(meetings.status, status));
    const term = q && withoutNul(q).trim();
    if (term) {
      const contains = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
      const match = or(
        ilike(meetings.title, contains),
        // Finds words that are still being typed. The text search below only knows whole words.
        ilike(transcripts.text, contains),
        sql`${transcripts.searchVector} @@ websearch_to_tsquery('english', ${term})`,
      );
      if (match) conds.push(match);
    }
    const cur = cursor ? decodeCursor(cursor) : null;
    if (cur) {
      const after = or(
        lt(meetings.startedAt, cur.startedAt),
        and(eq(meetings.startedAt, cur.startedAt), lt(meetings.id, cur.id)),
      );
      if (after) conds.push(after);
    }
    const rows = await db()
      .select({ m: meetings })
      .from(meetings)
      .leftJoin(transcripts, eq(transcripts.meetingId, meetings.id))
      .where(and(...conds))
      .orderBy(desc(meetings.startedAt), desc(meetings.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit).map((r) => r.m);
    const last = page.at(-1);
    return c.json(
      {
        items: await toMeetingDtos(page),
        nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
      },
      200,
    );
  })
  .openapi(createMeetingRoute, async (c) => {
    const userId = c.get("userId");
    await assertHasTime(userId).catch((err) => {
      if (err instanceof UsageLimitError) throw new HTTPException(403, { message: err.message });
      throw err;
    });
    const body = c.req.valid("json");
    const startedAt = body.startedAt ? new Date(body.startedAt) : new Date();
    const [m] = await db()
      .insert(meetings)
      .values({
        userId,
        title: body.title?.trim() || `Meeting on ${startedAt.toUTCString().slice(0, 22)}`,
        meetCode: body.meetCode ?? null,
        participants: body.participants ?? [],
        startedAt,
        status: "recording",
      })
      .returning();
    if (!m) throw new Error("Insert failed");
    track(userId, "recording started");
    const [dto] = await toMeetingDtos([m]);
    return c.json(dto as z.infer<typeof MeetingSchema>, 201);
  })
  .openapi(getRoute, async (c) => {
    const m = await getOwnedMeeting(c.get("userId"), c.req.valid("param").id);
    const [dto] = await toMeetingDtos([m]);
    return c.json(dto as z.infer<typeof MeetingSchema>, 200);
  })
  .openapi(updateRoute, async (c) => {
    const { id } = c.req.valid("param");
    await getOwnedMeeting(c.get("userId"), id);
    const body = c.req.valid("json");
    const [m] = await db()
      .update(meetings)
      .set({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.participants !== undefined ? { participants: body.participants } : {}),
      })
      .where(eq(meetings.id, id))
      .returning();
    if (!m) throw new Error("Update failed");
    const [dto] = await toMeetingDtos([m]);
    return c.json(dto as z.infer<typeof MeetingSchema>, 200);
  })
  .openapi(deleteRoute, async (c) => {
    const { id } = c.req.valid("param");
    await getOwnedMeeting(c.get("userId"), id);
    const [rec] = await db().select().from(recordings).where(eq(recordings.meetingId, id));
    await db().delete(meetings).where(eq(meetings.id, id));
    if (rec) await deleteObject(rec.storageKey).catch((e) => console.error("S3 delete failed", e));
    return c.body(null, 204);
  });
