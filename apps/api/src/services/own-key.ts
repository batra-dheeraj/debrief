import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { assemblyaiKeys } from "../db/schema.js";
import { env } from "../env.js";
import { reportError } from "../lib/error-reports.js";

/**
 * A user's own AssemblyAI key, used once Debrief's minutes or credit run out. Stored encrypted,
 * and never sent back to the browser.
 */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

const secret = () =>
  Buffer.from(hkdfSync("sha256", env().BETTER_AUTH_SECRET, "", "debrief-assemblyai-key", 32));

function encrypt(userId: string, key: string) {
  const iv = randomBytes(IV_BYTES);
  // Tied to the user, so a key copied to another account's row can't be read.
  const cipher = createCipheriv(ALGORITHM, secret(), iv).setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(key, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function decrypt(userId: string, stored: string) {
  const bytes = Buffer.from(stored, "base64");
  const decipher = createDecipheriv(ALGORITHM, secret(), bytes.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  })
    .setAAD(Buffer.from(userId))
    .setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  const data = bytes.subarray(IV_BYTES + TAG_BYTES);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export async function getOwnKey(userId: string): Promise<string | undefined> {
  const [row] = await db()
    .select({ encrypted: assemblyaiKeys.encrypted })
    .from(assemblyaiKeys)
    .where(eq(assemblyaiKeys.userId, userId));
  if (!row) return undefined;
  try {
    return decrypt(userId, row.encrypted);
  } catch (err) {
    // BETTER_AUTH_SECRET was changed. The user is asked for the key again.
    reportError("own-key", err);
    return undefined;
  }
}

export async function saveOwnKey(userId: string, key: string) {
  const encrypted = encrypt(userId, key);
  await db()
    .insert(assemblyaiKeys)
    .values({ userId, encrypted })
    .onConflictDoUpdate({ target: assemblyaiKeys.userId, set: { encrypted } });
}

export async function removeOwnKey(userId: string) {
  await db().delete(assemblyaiKeys).where(eq(assemblyaiKeys.userId, userId));
}
