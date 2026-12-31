import { eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { transcriptionUsage, transcripts } from "../db/schema.js";
import { env } from "../env.js";
import { ExpectedError } from "../lib/errors.js";
import { getOwnKey } from "./own-key.js";

/**
 * Per-user transcription allowance. Minutes are reserved before audio goes to AssemblyAI and kept
 * separately from meetings, so deleting a meeting doesn't give them back.
 */

/** Every transcription costs at least this much, so under-reported lengths gain nothing. */
const MIN_CHARGE_MS = 10_000;

/** The most one meeting can take past the allowance, so a forgotten recording has a known cost. */
export const MAX_OVERRUN_MEETING_MS = 4 * 60 * 60_000;

export class UsageLimitError extends ExpectedError {}

/** The allowance in ms, or null when unlimited. */
export function usageLimitMs(): number | null {
  const minutes = env().MAX_MINUTES_PER_USER;
  return minutes === undefined ? null : minutes * 60_000;
}

function limitError() {
  return new UsageLimitError(
    "You’ve used all your included recording time. To keep going, add your own AssemblyAI key in Settings.",
  );
}

export async function usedMs(userId: string): Promise<number> {
  const [row] = await db()
    .select({ usedMs: transcriptionUsage.usedMs })
    .from(transcriptionUsage)
    .where(eq(transcriptionUsage.userId, userId));
  return row?.usedMs ?? 0;
}

/** Throws when the user has no recording time left, and no key of their own to go on with. */
export async function assertHasTime(userId: string) {
  const limit = usageLimitMs();
  if (limit === null || (await usedMs(userId)) < limit) return;
  if (!(await getOwnKey(userId))) throw limitError();
}

/**
 * Takes `wantedMs` from the allowance and returns what was granted (null = unlimited). While any
 * time is left, the whole meeting is granted: notes that silently stop partway are worse than going
 * over once. With `withinLimit` it throws instead of going over.
 */
export async function reserveTime(
  userId: string,
  wantedMs: number,
  withinLimit = false,
): Promise<number | null> {
  const limit = usageLimitMs();
  if (limit === null) return null;
  return db().transaction(async (tx) => {
    await tx.insert(transcriptionUsage).values({ userId }).onConflictDoNothing();
    // The row lock makes simultaneous recordings share one allowance.
    const [row] = await tx
      .select()
      .from(transcriptionUsage)
      .where(eq(transcriptionUsage.userId, userId))
      .for("update");
    const left = limit - (row?.usedMs ?? 0);
    const wanted = Math.max(Math.round(wantedMs), MIN_CHARGE_MS);
    if (left <= 0 || (withinLimit && left < wanted)) throw limitError();
    const granted = Math.min(wanted, Math.max(left, MAX_OVERRUN_MEETING_MS));
    await tx
      .update(transcriptionUsage)
      .set({ usedMs: sql`${transcriptionUsage.usedMs} + ${granted}` })
      .where(eq(transcriptionUsage.userId, userId));
    return granted;
  });
}

export async function refundTime(userId: string, ms: number) {
  await db()
    .update(transcriptionUsage)
    .set({ usedMs: sql`greatest(0, ${transcriptionUsage.usedMs} - ${ms})` })
    .where(eq(transcriptionUsage.userId, userId));
}

/** Gives back the time of a transcript AssemblyAI could not process. Safe to call twice. */
export async function refundTranscript(userId: string, assemblyaiId: string) {
  const ms = await db().transaction(async (tx) => {
    const [t] = await tx
      .select({ reservedMs: transcripts.reservedMs })
      .from(transcripts)
      .where(eq(transcripts.assemblyaiId, assemblyaiId))
      .for("update");
    if (!t?.reservedMs) return 0;
    await tx
      .update(transcripts)
      .set({ reservedMs: null })
      .where(eq(transcripts.assemblyaiId, assemblyaiId));
    return t.reservedMs;
  });
  if (ms > 0) await refundTime(userId, ms);
}
