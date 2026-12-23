import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { db } from "../db/client.js";
import { meetings } from "../db/schema.js";

export async function getOwnedMeeting(userId: string, id: string) {
  const [m] = await db()
    .select()
    .from(meetings)
    .where(and(eq(meetings.id, id), eq(meetings.userId, userId)));
  if (!m) throw new HTTPException(404, { message: "Meeting not found" });
  return m;
}

export const iso = (d: Date | null) => (d ? d.toISOString() : null);
