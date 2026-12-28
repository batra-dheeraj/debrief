import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { user } from "../db/schema.js";
import { enqueue } from "../jobs/queue.js";
import { deleteAnalytics } from "../lib/analytics.js";
import { reportError } from "../lib/error-reports.js";
import { deleteRecordingsOf } from "../lib/storage.js";

/** Longer than an upload link lasts (an hour), so nothing can arrive after the sweep. */
const SWEEP_AFTER_S = 2 * 60 * 60;

/** Deletes a user and all they own. The database removes the rows that belong to them. */
export async function deleteAccount(userId: string) {
  await db().transaction(async (tx) => {
    await tx.delete(user).where(eq(user.id, userId));
    // Inside the transaction, so an account never goes without its sweep being planned.
    await enqueue("sweep-deleted-account", { userId }, { startAfter: SWEEP_AFTER_S });
  });
  await deleteRecordingsOf(userId).catch((err) => reportError("delete-account", err));
}

/**
 * Removes audio that was still uploading or that storage failed to delete, and the user's analytics.
 * Safe to repeat.
 */
export async function sweepDeletedAccount(userId: string) {
  const [found] = await db().select({ id: user.id }).from(user).where(eq(user.id, userId));
  if (found) return;
  await deleteRecordingsOf(userId);
  await deleteAnalytics(userId).catch((err) => {
    reportError("delete-analytics", err);
    throw err;
  });
}
