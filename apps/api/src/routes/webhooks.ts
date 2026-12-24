import { timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../env.js";
import { enqueue } from "../jobs/queue.js";

const Payload = z.object({ transcript_id: z.string(), status: z.string() });

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** AssemblyAI calls this when a transcript finishes. Must answer 2xx within 10s, so we only enqueue. */
export const webhookRoutes = new Hono().post("/assemblyai", async (c) => {
  const secret = c.req.header("X-Debrief-Webhook-Secret") ?? "";
  if (!safeEqual(secret, env().WEBHOOK_SECRET)) return c.json({ error: "Forbidden" }, 403);
  const parsed = Payload.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Bad payload" }, 400);
  await enqueue("ingest-transcript", { assemblyaiId: parsed.data.transcript_id });
  return c.json({ ok: true });
});
