import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { eq, sql } from "drizzle-orm";
import { auth } from "../auth.js";
import type { AppEnv } from "../context.js";
import { db } from "../db/client.js";
import { user } from "../db/schema.js";
import { track } from "../lib/analytics.js";
import { isKeyAccepted } from "../lib/assemblyai.js";
import { deleteAccount } from "../services/account.js";
import { getOwnKey, removeOwnKey, saveOwnKey } from "../services/own-key.js";
import { usageLimitMs, usedMs } from "../services/usage.js";
import { ErrorSchema, errorResponses, StatsSchema, security, UserSchema } from "./schemas.js";

const meRoute = createRoute({
  method: "get",
  path: "/me",
  operationId: "getMe",
  tags: ["Account"],
  summary: "The signed-in user",
  security,
  responses: {
    200: { description: "User", content: { "application/json": { schema: UserSchema } } },
    401: errorResponses[401],
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: "/me",
  operationId: "deleteAccount",
  tags: ["Account"],
  summary: "Delete the signed-in user's account, with all their meetings and audio",
  security,
  responses: { 204: { description: "Deleted" }, 401: errorResponses[401] },
});

const statsRoute = createRoute({
  method: "get",
  path: "/stats",
  operationId: "getStats",
  tags: ["Account"],
  summary: "Dashboard statistics",
  security,
  responses: {
    200: { description: "Stats", content: { "application/json": { schema: StatsSchema } } },
    401: errorResponses[401],
  },
});

const extensionTokenRoute = createRoute({
  method: "post",
  path: "/extension/token",
  operationId: "createExtensionToken",
  tags: ["Account"],
  summary: "Issue a bearer token for the Debrief Chrome extension",
  description:
    "Creates a separate long-lived session so signing out of the dashboard does not disconnect the extension.",
  security,
  responses: {
    200: {
      description: "Token",
      content: {
        "application/json": {
          schema: z
            .object({ token: z.string(), expiresAt: z.iso.datetime() })
            .openapi("ExtensionToken"),
        },
      },
    },
    401: errorResponses[401],
  },
});

const saveKeyRoute = createRoute({
  method: "put",
  path: "/me/assemblyai-key",
  operationId: "saveAssemblyaiKey",
  tags: ["Account"],
  summary: "Save the user's own AssemblyAI key, used when the included recording time runs out",
  security,
  request: {
    body: {
      required: true,
      content: {
        "application/json": { schema: z.object({ key: z.string().trim().min(1).max(200) }) },
      },
    },
  },
  responses: {
    204: { description: "Saved" },
    400: {
      description: "AssemblyAI rejected the key",
      content: { "application/json": { schema: ErrorSchema } },
    },
    401: errorResponses[401],
    502: {
      description: "AssemblyAI could not be reached",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

const removeKeyRoute = createRoute({
  method: "delete",
  path: "/me/assemblyai-key",
  operationId: "removeAssemblyaiKey",
  tags: ["Account"],
  summary: "Remove the user's own AssemblyAI key",
  security,
  responses: { 204: { description: "Removed" }, 401: errorResponses[401] },
});

export const accountRoutes = new OpenAPIHono<AppEnv>()
  .openapi(meRoute, async (c) => {
    const [u] = await db()
      .select()
      .from(user)
      .where(eq(user.id, c.get("userId")));
    if (!u) return c.json({ error: "Unauthorized" }, 401);
    const { id, name, email, image } = u;
    return c.json({ id, name, email, image }, 200);
  })
  .openapi(deleteRoute, async (c) => {
    await deleteAccount(c.get("userId"));
    return c.body(null, 204);
  })
  .openapi(statsRoute, async (c) => {
    const userId = c.get("userId");
    const result = await db().execute<{
      total_meetings: number;
      total_duration_ms: number;
      meetings_this_week: number;
      processing: number;
      open_action_items: number;
    }>(sql`
      select
        count(*)::int as total_meetings,
        coalesce(sum(m.duration_ms), 0)::bigint::float8 as total_duration_ms,
        count(*) filter (where m.started_at >= now() - interval '7 days')::int as meetings_this_week,
        count(*) filter (where m.status in ('recording','uploading','queued','transcribing','structuring'))::int as processing,
        coalesce(sum((
          select count(*) from jsonb_array_elements(n.data->'actionItems') ai
          where (ai->>'done')::boolean = false
        )), 0)::int as open_action_items
      from meetings m
      left join meeting_notes n on n.meeting_id = m.id
      where m.user_id = ${userId}
    `);
    const r = result.rows[0];
    return c.json(
      {
        totalMeetings: r?.total_meetings ?? 0,
        totalDurationMs: Math.round(r?.total_duration_ms ?? 0),
        meetingsThisWeek: r?.meetings_this_week ?? 0,
        openActionItems: r?.open_action_items ?? 0,
        processing: r?.processing ?? 0,
        usedMs: await usedMs(userId),
        limitMs: usageLimitMs(),
        ownKeyEnd: (await getOwnKey(userId))?.slice(-4) ?? null,
      },
      200,
    );
  })
  .openapi(extensionTokenRoute, async (c) => {
    const ctx = await auth().$context;
    const s = await ctx.internalAdapter.createSession(c.get("userId"));
    if (!s) return c.json({ error: "Could not create session" }, 401);
    track(c.get("userId"), "extension connected");
    return c.json({ token: s.token, expiresAt: s.expiresAt.toISOString() }, 200);
  })
  .openapi(saveKeyRoute, async (c) => {
    const { key } = c.req.valid("json");
    const accepted = await isKeyAccepted(key).catch(() => null);
    if (accepted === null) {
      track(c.get("userId"), "key rejected", { reason: "no answer" });
      return c.json({ error: "AssemblyAI isn't answering. Try again in a minute." }, 502);
    }
    if (!accepted) {
      track(c.get("userId"), "key rejected", { reason: "not accepted" });
      return c.json(
        { error: "AssemblyAI didn't accept this key. Copy the whole key and try again." },
        400,
      );
    }
    await saveOwnKey(c.get("userId"), key);
    track(c.get("userId"), "key saved");
    return c.body(null, 204);
  })
  .openapi(removeKeyRoute, async (c) => {
    await removeOwnKey(c.get("userId"));
    track(c.get("userId"), "key removed");
    return c.body(null, 204);
  });
