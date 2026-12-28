import { z } from "@hono/zod-openapi";

/** Postgres can't store the NUL character. For every text input that is saved or searched. */
export const withoutNul = (text: string) => text.replaceAll("\0", "");

export const ErrorSchema = z.object({ error: z.string() }).openapi("ApiError");

export const MeetingStatusSchema = z
  .enum(["recording", "uploading", "queued", "transcribing", "structuring", "ready", "failed"])
  .openapi("MeetingStatus");

export const ParticipantSchema = z
  .object({ name: z.string().overwrite(withoutNul) })
  .openapi("Participant");

export const MeetingSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    meetCode: z.string().nullable(),
    status: MeetingStatusSchema,
    error: z.string().nullable(),
    participants: z.array(ParticipantSchema),
    startedAt: z.iso.datetime(),
    endedAt: z.iso.datetime().nullable(),
    durationMs: z.number().int().nullable(),
    speakerCount: z.number().int(),
    openActionItems: z.number().int(),
    tldr: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .openapi("Meeting");

export const MeetingListSchema = z
  .object({ items: z.array(MeetingSchema), nextCursor: z.string().nullable() })
  .openapi("MeetingList");

export const IdParam = z.object({
  id: z.uuid().openapi({ param: { name: "id", in: "path" } }),
});

export const SpeakerSchema = z
  .object({ label: z.string(), displayName: z.string() })
  .openapi("Speaker");

export const UtteranceSchema = z
  .object({
    id: z.uuid(),
    speakerLabel: z.string(),
    startMs: z.number().int(),
    endMs: z.number().int(),
    text: z.string(),
  })
  .openapi("Utterance");

export const TranscriptSchema = z
  .object({
    language: z.string().nullable(),
    confidence: z.number().nullable(),
    speechModel: z.string().nullable(),
    speakers: z.array(SpeakerSchema),
    utterances: z.array(UtteranceSchema),
  })
  .openapi("Transcript");

export const StatsSchema = z
  .object({
    totalMeetings: z.number().int(),
    totalDurationMs: z.number().int(),
    meetingsThisWeek: z.number().int(),
    openActionItems: z.number().int(),
    processing: z.number().int(),
    usedMs: z.number().int().openapi({ description: "Recording time counted towards the limit" }),
    limitMs: z.number().int().nullable().openapi({ description: "null means no limit" }),
    ownKeyEnd: z.string().nullable().openapi({
      description: "Last characters of the user's own AssemblyAI key. null means none is saved",
    }),
  })
  .openapi("Stats");

export const UserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    admin: z.boolean().openapi({ description: "May open the admin page" }),
  })
  .openapi("User");

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: ErrorSchema } },
});

export const errorResponses = {
  401: errorResponse("Not signed in"),
  404: errorResponse("Not found"),
};
export const conflictResponse = { 409: errorResponse("Conflict with the meeting's current state") };

export const security: Array<Record<string, string[]>> = [{ cookieAuth: [] }, { bearerAuth: [] }];
