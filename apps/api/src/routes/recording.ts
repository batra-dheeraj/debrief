import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../context.js";
import { db } from "../db/client.js";
import { meetings, recordings, transcripts } from "../db/schema.js";
import { enqueue } from "../jobs/queue.js";
import { track } from "../lib/analytics.js";
import { reportError } from "../lib/error-reports.js";
import {
  getObjectEnd,
  headObject,
  presignDownload,
  presignUpload,
  recordingKey,
} from "../lib/storage.js";
import { WEBM_END_BYTES, webmDurationMs } from "../lib/webm.js";
import { SECOND_TRY_LANGUAGE } from "../services/pipeline.js";
import { getOwnedMeeting } from "./helpers.js";
import { toMeetingDtos } from "./meetings.js";
import { conflictResponse, errorResponses, IdParam, MeetingSchema, security } from "./schemas.js";

const MIME_EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

const uploadUrlRoute = createRoute({
  method: "post",
  path: "/meetings/{id}/recording/upload-url",
  operationId: "createRecordingUploadUrl",
  tags: ["Recording"],
  summary: "Get a presigned URL to PUT the meeting audio to",
  security,
  request: {
    params: IdParam,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            mimeType: z.enum(Object.keys(MIME_EXT) as [string, ...string[]]).default("audio/webm"),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Presigned upload",
      content: {
        "application/json": {
          schema: z
            .object({
              uploadUrl: z.url(),
              method: z.literal("PUT"),
              headers: z.record(z.string(), z.string()),
              expiresAt: z.iso.datetime(),
            })
            .openapi("RecordingUpload"),
        },
      },
    },
    ...errorResponses,
    ...conflictResponse,
  },
});

const completeRoute = createRoute({
  method: "post",
  path: "/meetings/{id}/recording/complete",
  operationId: "completeRecording",
  tags: ["Recording"],
  summary: "Mark the upload finished and start transcription",
  security,
  request: {
    params: IdParam,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            endedAt: z.iso.datetime().optional(),
            durationMs: z.number().int().nonnegative().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: "Queued", content: { "application/json": { schema: MeetingSchema } } },
    ...errorResponses,
    ...conflictResponse,
  },
});

const playbackRoute = createRoute({
  method: "get",
  path: "/meetings/{id}/recording/url",
  operationId: "getRecordingUrl",
  tags: ["Recording"],
  summary: "Get a short-lived URL to play the meeting audio",
  security,
  request: { params: IdParam },
  responses: {
    200: {
      description: "Playback URL",
      content: {
        "application/json": {
          schema: z
            .object({ url: z.url(), mimeType: z.string(), expiresAt: z.iso.datetime() })
            .openapi("RecordingUrl"),
        },
      },
    },
    ...errorResponses,
  },
});

const retryRoute = createRoute({
  method: "post",
  path: "/meetings/{id}/retry",
  operationId: "retryMeeting",
  tags: ["Recording"],
  summary: "Retry the processing pipeline of a failed meeting",
  security,
  request: { params: IdParam },
  responses: {
    200: { description: "Re-queued", content: { "application/json": { schema: MeetingSchema } } },
    ...errorResponses,
    ...conflictResponse,
  },
});

/** The length according to the audio itself, or null when that can't be read. */
async function measureMs(rec: typeof recordings.$inferSelect, size: number) {
  if (rec.mimeType !== "audio/webm") return null;
  try {
    return webmDurationMs(await getObjectEnd(rec.storageKey, size, WEBM_END_BYTES));
  } catch (err) {
    reportError("api", err, { meetingId: rec.meetingId });
    return null;
  }
}

async function meetingDto(id: string) {
  const [m] = await db().select().from(meetings).where(eq(meetings.id, id));
  if (!m) throw new HTTPException(404, { message: "Meeting not found" });
  const [dto] = await toMeetingDtos([m]);
  return dto as z.infer<typeof MeetingSchema>;
}

export const recordingRoutes = new OpenAPIHono<AppEnv>()
  .openapi(uploadUrlRoute, async (c) => {
    const userId = c.get("userId");
    const { id } = c.req.valid("param");
    const { mimeType } = c.req.valid("json");
    const m = await getOwnedMeeting(userId, id);
    if (!["recording", "uploading", "failed"].includes(m.status)) {
      return c.json({ error: `Cannot upload while meeting is ${m.status}` }, 409);
    }
    const key = recordingKey(userId, id, MIME_EXT[mimeType] ?? "bin");
    const expiresIn = 3600;
    const uploadUrl = await presignUpload(key, mimeType, expiresIn);
    await db()
      .insert(recordings)
      .values({ meetingId: id, storageKey: key, mimeType })
      .onConflictDoUpdate({
        target: recordings.meetingId,
        set: { storageKey: key, mimeType, uploadedAt: null },
      });
    await db()
      .update(meetings)
      .set({ status: "uploading", error: null })
      .where(eq(meetings.id, id));
    return c.json(
      {
        uploadUrl,
        method: "PUT" as const,
        headers: { "Content-Type": mimeType },
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
      },
      200,
    );
  })
  .openapi(completeRoute, async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const m = await getOwnedMeeting(c.get("userId"), id);
    if (m.status !== "uploading") {
      return c.json({ error: `Cannot complete while meeting is ${m.status}` }, 409);
    }
    const [rec] = await db().select().from(recordings).where(eq(recordings.meetingId, id));
    const head = rec ? await headObject(rec.storageKey) : null;
    if (!rec || !head || head.size === 0) {
      return c.json({ error: "Recording has not been uploaded" }, 409);
    }
    await db()
      .update(recordings)
      .set({ sizeBytes: head.size, uploadedAt: new Date() })
      .where(eq(recordings.meetingId, id));
    // A retried upload can't say how long the recording was, and by then the clock is hours off.
    const durationMs = body.durationMs ?? (await measureMs(rec, head.size));
    const now = body.endedAt ? new Date(body.endedAt) : new Date();
    const endedAt =
      body.durationMs === undefined && durationMs !== null
        ? new Date(m.startedAt.getTime() + durationMs)
        : now;
    const lengthMs = durationMs ?? endedAt.getTime() - m.startedAt.getTime();
    await db()
      .update(meetings)
      .set({
        status: "queued",
        endedAt,
        durationMs: lengthMs,
      })
      .where(eq(meetings.id, id));
    await enqueue("transcribe", { meetingId: id });
    track(m.userId, "recording uploaded", { minutes: Math.round(lengthMs / 60_000) });
    return c.json(await meetingDto(id), 200);
  })
  .openapi(playbackRoute, async (c) => {
    const { id } = c.req.valid("param");
    await getOwnedMeeting(c.get("userId"), id);
    const [rec] = await db().select().from(recordings).where(eq(recordings.meetingId, id));
    if (!rec?.uploadedAt) return c.json({ error: "No recording available" }, 404);
    const expiresIn = 3600;
    return c.json(
      {
        url: await presignDownload(rec.storageKey, expiresIn),
        mimeType: rec.mimeType,
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
      },
      200,
    );
  })
  .openapi(retryRoute, async (c) => {
    const { id } = c.req.valid("param");
    const m = await getOwnedMeeting(c.get("userId"), id);
    if (m.status !== "failed") return c.json({ error: "Only failed meetings can be retried" }, 409);
    const [t] = await db().select().from(transcripts).where(eq(transcripts.meetingId, id));
    if (t?.completedAt && !t.text && t.language !== SECOND_TRY_LANGUAGE) {
      // Notes can't come from an empty transcript, so listen again instead.
      await db().update(meetings).set({ status: "queued", error: null }).where(eq(meetings.id, id));
      await enqueue("transcribe", { meetingId: id, language: SECOND_TRY_LANGUAGE });
    } else if (t?.completedAt) {
      await db()
        .update(meetings)
        .set({ status: "structuring", error: null })
        .where(eq(meetings.id, id));
      await enqueue("structure", { meetingId: id });
    } else {
      const [rec] = await db().select().from(recordings).where(eq(recordings.meetingId, id));
      if (!rec?.uploadedAt) return c.json({ error: "No uploaded recording to retry" }, 409);
      await db().update(meetings).set({ status: "queued", error: null }).where(eq(meetings.id, id));
      await enqueue("transcribe", { meetingId: id });
    }
    return c.json(await meetingDto(id), 200);
  });
