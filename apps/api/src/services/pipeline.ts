import { and, asc, eq, isNotNull, isNull, lt, notExists, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import {
  assemblyaiKeys,
  meetingNotes,
  meetings,
  recordings,
  speakers,
  transcriptionUsage,
  transcripts,
  utterances,
} from "../db/schema.js";
import { env } from "../env.js";
import { track } from "../lib/analytics.js";
import * as aai from "../lib/assemblyai.js";
import { reportError } from "../lib/error-reports.js";
import { ExpectedError, PermanentError } from "../lib/errors.js";
import { generateNotes } from "../lib/llm.js";
import { toMeetingNotes } from "../lib/notes-schema.js";
import { getObjectStream } from "../lib/storage.js";
import { getOwnKey } from "./own-key.js";
import { NOTES_SYSTEM_PROMPT, renderTranscriptForPrompt } from "./prompt.js";
import {
  MAX_OVERRUN_MEETING_MS,
  refundTime,
  refundTranscript,
  reserveTime,
  UsageLimitError,
} from "./usage.js";

/** Allowance for the reported length being slightly shorter than the audio. */
const END_GRACE_MS = 5_000;

/** Loose comparison key for action items, so rewording like a trailing period still matches. */
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

type Enqueue = (
  job: "structure" | "transcribe",
  data: { meetingId: string; language?: string },
) => Promise<void>;

/**
 * Detection can mistake quiet Hindi for English and then return no words at all. Naming the
 * language finds them, and still returns nothing for plain noise.
 */
export const SECOND_TRY_LANGUAGE = "hi";

type Step = "transcript" | "notes";

/** Leaves temporary errors to the queue's next attempt, and shows the user every other one. */
async function failOrRetry(meetingId: string, step: Step, err: unknown, lastTry: boolean) {
  if (!lastTry && !(err instanceof PermanentError)) throw err;
  await fail(meetingId, step, err);
}

async function fail(meetingId: string, step: Step, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (err instanceof ExpectedError) console.log(`[pipeline] ${meetingId}: ${message}`);
  else reportError("pipeline", err, { meetingId });
  const [failed] = await db()
    .update(meetings)
    .set({ status: "failed", error: message.slice(0, 1000) })
    .where(eq(meetings.id, meetingId))
    .returning({ userId: meetings.userId });
  // The kind of error only: messages can quote the meeting.
  const reason = err instanceof Error ? err.constructor.name : "unknown";
  if (failed) track(failed.userId, "meeting failed", { step, reason });
}

const OWN_KEY_REJECTED =
  "AssemblyAI didn't accept your own AssemblyAI key. Check that its account has credit, or save a new key in Settings, then try again.";
const DEBRIEF_KEY_REJECTED =
  "Debrief can't transcribe with its own account right now. Add your own AssemblyAI key in Settings, then try again.";
const NOTES_REJECTED =
  "Debrief can't write notes with its own account right now. Try again later, or add your own AssemblyAI key in Settings. Its account needs a paid balance, because free credit doesn't cover notes.";

/** Uploads and submits the audio with one key, because only that key's account can read it. */
async function submitAudio(storageKey: string, opts: Omit<aai.SubmitOptions, "audioUrl">) {
  const e = env();
  // Upload through AssemblyAI's /v2/upload so private/local storage still works.
  const audioUrl = await aai.uploadAudio(await getObjectStream(storageKey), opts.apiKey);
  const { id } = await aai.submitTranscript({
    ...opts,
    audioUrl,
    webhookUrl: e.WEBHOOKS_ENABLED ? `${e.PUBLIC_API_URL}/webhooks/assemblyai` : undefined,
    webhookSecret: e.WEBHOOK_SECRET,
  });
  return id;
}

/**
 * Step 1: hand the recording to AssemblyAI. Debrief's minutes come first. The user's own key takes
 * over when they don't cover the whole recording, or when Debrief's account is out of credit.
 * A `language` means a second try, already paid for.
 */
export async function startTranscription(meetingId: string, lastTry = true, language?: string) {
  let reserved: { userId: string; ms: number } | undefined;
  const refund = async () => {
    const taken = reserved;
    reserved = undefined;
    if (taken) await refundTime(taken.userId, taken.ms);
  };
  try {
    const [rec] = await db().select().from(recordings).where(eq(recordings.meetingId, meetingId));
    if (!rec) throw new PermanentError("No recording uploaded for this meeting");

    const [meeting] = await db()
      .update(meetings)
      .set({ status: "transcribing", error: null })
      .where(eq(meetings.id, meetingId))
      .returning();
    if (!meeting) return;
    const apiKey = await getOwnKey(meeting.userId);
    const [first] = language
      ? await db()
          .select({ reservedMs: transcripts.reservedMs, ownKey: transcripts.ownKey })
          .from(transcripts)
          .where(eq(transcripts.meetingId, meetingId))
      : [];

    let id: string | undefined;
    let reservedMs: number | null = null;
    if (!first?.ownKey) {
      try {
        if (first) reservedMs = first.reservedMs;
        else {
          const wantedMs = meeting.durationMs ?? 0;
          reservedMs = await reserveTime(meeting.userId, wantedMs, apiKey !== undefined);
          if (reservedMs !== null) reserved = { userId: meeting.userId, ms: reservedMs };
        }
        const endAtMs = reservedMs === null ? undefined : reservedMs + END_GRACE_MS;
        id = await submitAudio(rec.storageKey, { language, endAtMs });
      } catch (err) {
        const rejected = err instanceof aai.AssemblyAIAccountError;
        // Our account needs attention, even if the user's key saves this recording.
        if (rejected) reportError("pipeline", err, { meetingId });
        if (!rejected && !(err instanceof UsageLimitError)) throw err;
        if (!apiKey) throw rejected ? new ExpectedError(DEBRIEF_KEY_REJECTED) : err;
        await refund();
        reservedMs = null;
      }
    }
    const ownKey = id === undefined;
    if (id === undefined) {
      if (!apiKey) throw new ExpectedError(OWN_KEY_REJECTED);
      try {
        id = await submitAudio(rec.storageKey, { language, apiKey });
      } catch (err) {
        throw err instanceof aai.AssemblyAIAccountError ? new ExpectedError(OWN_KEY_REJECTED) : err;
      }
    }
    reserved = undefined; // Submitted, so from here on the time counts.

    await db()
      .insert(transcripts)
      .values({ meetingId, assemblyaiId: id, reservedMs, ownKey })
      .onConflictDoUpdate({
        target: transcripts.meetingId,
        set: { assemblyaiId: id, reservedMs, ownKey, text: null, completedAt: null },
      });
  } catch (err) {
    await refund();
    await failOrRetry(meetingId, "transcript", err, lastTry);
  }
}

/** Step 2: pull a finished transcript (called from the webhook or the poller). Idempotent. */
export async function ingestTranscript(assemblyaiId: string, enqueue: Enqueue) {
  const [row] = await db()
    .select({
      meetingId: transcripts.meetingId,
      userId: meetings.userId,
      status: meetings.status,
      durationMs: meetings.durationMs,
      ownKey: transcripts.ownKey,
    })
    .from(transcripts)
    .innerJoin(meetings, eq(meetings.id, transcripts.meetingId))
    .where(eq(transcripts.assemblyaiId, assemblyaiId));
  if (row?.status !== "transcribing") return;

  let t: aai.TranscriptResponse;
  try {
    const apiKey = row.ownKey ? await getOwnKey(row.userId) : undefined;
    if (row.ownKey && !apiKey) throw new ExpectedError(OWN_KEY_REJECTED);
    t = await aai.getTranscript(assemblyaiId, apiKey);
  } catch (err) {
    // The key was removed, or replaced by another account's. Without this we'd ask forever.
    if (!row.ownKey || !(err instanceof PermanentError)) throw err;
    await fail(row.meetingId, "transcript", new ExpectedError(OWN_KEY_REJECTED));
    return;
  }
  if (t.status === "queued" || t.status === "processing") return;
  if (t.status === "error") {
    await refundTranscript(row.userId, assemblyaiId);
    await fail(
      row.meetingId,
      "transcript",
      new Error(`Transcription failed: ${t.error ?? "unknown error"}`),
    );
    return;
  }

  const utts = t.utterances ?? [];
  if (utts.length === 0 && t.language_code !== SECOND_TRY_LANGUAGE) {
    // One transaction, so a webhook and the poller can't both queue it, and a failure undoes it.
    await db().transaction(async (tx) => {
      const [claimed] = await tx
        .update(meetings)
        .set({ status: "queued" })
        .where(and(eq(meetings.id, row.meetingId), eq(meetings.status, "transcribing")))
        .returning({ id: meetings.id });
      if (claimed) {
        await enqueue("transcribe", { meetingId: claimed.id, language: SECOND_TRY_LANGUAGE });
      }
    });
    return;
  }
  await db().transaction(async (tx) => {
    await tx
      .update(transcripts)
      .set({
        text: t.text ?? "",
        language: t.language_code ?? null,
        confidence: t.confidence ?? null,
        speechModel: t.speech_model_used ?? null,
        completedAt: new Date(),
      })
      .where(eq(transcripts.assemblyaiId, assemblyaiId));
    await tx.delete(utterances).where(eq(utterances.meetingId, row.meetingId));
    if (utts.length > 0) {
      await tx.insert(utterances).values(
        utts.map((u, i) => ({
          meetingId: row.meetingId,
          seq: i,
          speakerLabel: u.speaker,
          startMs: Math.round(u.start),
          endMs: Math.round(u.end),
          text: u.text,
          confidence: u.confidence ?? null,
        })),
      );
      const labels = [...new Set(utts.map((u) => u.speaker))];
      await tx
        .insert(speakers)
        .values(
          labels.map((label) => ({
            meetingId: row.meetingId,
            label,
            displayName: `Speaker ${label}`,
          })),
        )
        .onConflictDoNothing();
    }
    await tx
      .update(meetings)
      .set({
        status: "structuring",
        durationMs:
          row.durationMs ?? (t.audio_duration ? Math.round(t.audio_duration * 1000) : null),
      })
      .where(eq(meetings.id, row.meetingId));
  });

  track(row.userId, "transcript ready", { own_key: row.ownKey });
  await enqueue("structure", { meetingId: row.meetingId });
}

/** Fallback for missed webhooks / local dev: check every transcript still in flight. */
export async function pollPendingTranscripts(enqueue: Enqueue) {
  const pending = await db()
    .select({ assemblyaiId: transcripts.assemblyaiId })
    .from(transcripts)
    .innerJoin(meetings, eq(meetings.id, transcripts.meetingId))
    .where(and(eq(meetings.status, "transcribing"), isNull(transcripts.completedAt)));
  for (const p of pending) {
    try {
      await ingestTranscript(p.assemblyaiId, enqueue);
    } catch (err) {
      reportError("poller", err);
    }
  }
}

/** Longer than any healthy attempt, which marks the meeting again when it starts. */
const STUCK_AFTER_MS = 20 * 60_000;

/** Restarts notes whose job was lost, for example when the server stopped before queueing it. */
export async function restartStuckNotes(enqueue: Enqueue) {
  const stuck = await db()
    .update(meetings)
    .set({ status: "structuring", updatedAt: new Date() })
    .where(
      and(
        eq(meetings.status, "structuring"),
        lt(meetings.updatedAt, new Date(Date.now() - STUCK_AFTER_MS)),
      ),
    )
    .returning({ id: meetings.id });
  for (const m of stuck) await enqueue("structure", { meetingId: m.id });
}

/**
 * Transcribes meetings again that were cut where the user's time ran out, which happened until
 * January 2027. Left alone: named speakers, because a new transcript can swap them, and people with
 * their own key, because it would be charged.
 */
export async function finishCutMeetings(enqueue: Enqueue) {
  const cut = await db()
    .select({ id: meetings.id, userId: meetings.userId, reservedMs: transcripts.reservedMs })
    .from(meetings)
    .innerJoin(transcripts, eq(transcripts.meetingId, meetings.id))
    .innerJoin(recordings, eq(recordings.meetingId, meetings.id))
    .where(
      and(
        eq(meetings.status, "ready"),
        eq(transcripts.ownKey, false),
        isNotNull(transcripts.completedAt),
        lt(
          transcripts.reservedMs,
          sql`least(${meetings.durationMs}, ${MAX_OVERRUN_MEETING_MS}::int) - ${END_GRACE_MS}::int`,
        ),
        notExists(
          db().select().from(assemblyaiKeys).where(eq(assemblyaiKeys.userId, meetings.userId)),
        ),
        notExists(
          db()
            .select()
            .from(speakers)
            .where(
              and(
                eq(speakers.meetingId, meetings.id),
                sql`${speakers.displayName} <> 'Speaker ' || ${speakers.label}`,
              ),
            ),
        ),
      ),
    );
  for (const m of cut) {
    // One transaction, so the time is given back once, and only if the new try is queued.
    await db().transaction(async (tx) => {
      const [claimed] = await tx
        .update(meetings)
        .set({ status: "queued" })
        .where(and(eq(meetings.id, m.id), eq(meetings.status, "ready")))
        .returning({ id: meetings.id });
      if (!claimed) return;
      await tx.update(transcripts).set({ reservedMs: null }).where(eq(transcripts.meetingId, m.id));
      await tx
        .update(transcriptionUsage)
        .set({ usedMs: sql`greatest(0, ${transcriptionUsage.usedMs} - ${m.reservedMs ?? 0}::int)` })
        .where(eq(transcriptionUsage.userId, m.userId));
      await enqueue("transcribe", { meetingId: m.id });
    });
  }
}

/** Writes notes with the key that made the transcript, then with the other one if it can't pay. */
async function writeNotes(meetingId: string, transcript: string) {
  const [meeting] = await db()
    .select({ userId: meetings.userId, ownKey: transcripts.ownKey })
    .from(meetings)
    .leftJoin(transcripts, eq(transcripts.meetingId, meetings.id))
    .where(eq(meetings.id, meetingId));
  const ownKey = meeting && (await getOwnKey(meeting.userId));
  const keys = ownKey ? (meeting.ownKey ? [ownKey, undefined] : [undefined, ownKey]) : [undefined];
  for (const key of keys) {
    try {
      return await generateNotes(NOTES_SYSTEM_PROMPT, transcript, key);
    } catch (err) {
      // AssemblyAI's free credit doesn't cover notes, and it doesn't document how it says so.
      const kind = key ? aai.AssemblyAIError : aai.AssemblyAIAccountError;
      if (!(err instanceof kind)) throw err;
      if (!key) reportError("pipeline", err, { meetingId });
    }
  }
  throw new ExpectedError(NOTES_REJECTED);
}

/** Step 3: ask the LLM Gateway for the structured layout. */
export async function structureMeeting(meetingId: string, lastTry = true) {
  try {
    await db()
      .update(meetings)
      .set({ status: "structuring", error: null })
      .where(eq(meetings.id, meetingId));

    const names = new Map(
      (await db().select().from(speakers).where(eq(speakers.meetingId, meetingId))).map((s) => [
        s.label,
        s.displayName,
      ]),
    );
    const lines = await db()
      .select()
      .from(utterances)
      .where(eq(utterances.meetingId, meetingId))
      .orderBy(asc(utterances.seq));
    if (lines.length === 0)
      throw new ExpectedError(
        "We couldn't find any speech in this recording. Check that the microphone is allowed and that people could be heard.",
      );

    const transcript = renderTranscriptForPrompt(
      lines.map((u) => ({
        speaker: names.get(u.speakerLabel) ?? `Speaker ${u.speakerLabel}`,
        startMs: u.startMs,
        text: u.text,
      })),
    );
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await writeNotes(meetingId, transcript);
        const notes = toMeetingNotes(res.notes);
        // Keep checkboxes the user already ticked when notes are regenerated.
        const [previous] = await db()
          .select({ data: meetingNotes.data })
          .from(meetingNotes)
          .where(eq(meetingNotes.meetingId, meetingId));
        const [rec] = await db()
          .select({ uploadedAt: recordings.uploadedAt })
          .from(recordings)
          .where(eq(recordings.meetingId, meetingId));
        const doneTexts = new Set(
          previous?.data.actionItems.filter((a) => a.done).map((a) => normalize(a.text)),
        );
        for (const item of notes.actionItems) {
          if (doneTexts.has(normalize(item.text))) item.done = true;
        }
        await db()
          .insert(meetingNotes)
          .values({ meetingId, data: notes, model: res.model })
          .onConflictDoUpdate({
            target: meetingNotes.meetingId,
            set: { data: notes, model: res.model },
          });
        const [ready] = await db()
          .update(meetings)
          .set({ status: "ready" })
          .where(eq(meetings.id, meetingId))
          .returning({ userId: meetings.userId });
        if (ready) {
          const waitedMs = rec?.uploadedAt && Date.now() - rec.uploadedAt.getTime();
          track(ready.userId, "notes ready", {
            // Notes are also rewritten, for example after a speaker is named.
            first: !previous,
            seconds_since_upload: !previous && waitedMs ? Math.round(waitedMs / 1000) : null,
          });
        }
        return;
      } catch (err) {
        lastError = err;
        // Malformed output is usually fine the next time.
        if (err instanceof PermanentError) break;
      }
    }
    throw lastError;
  } catch (err) {
    await failOrRetry(meetingId, "notes", err, lastTry);
  }
}
