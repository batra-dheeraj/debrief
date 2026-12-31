import { existsSync } from "node:fs";
import { join } from "node:path";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { auth } from "../auth.js";
import { env } from "../env.js";
import { linkVisitor, track, trackVisitor } from "../lib/analytics.js";
import { NAMES, PAGES, REASONS, USER_EVENTS, VISITOR_EVENTS } from "../lib/event-names.js";

const configRoute = createRoute({
  method: "get",
  path: "/public/config",
  operationId: "getPublicConfig",
  tags: ["Account"],
  summary: "Public client configuration (no sign-in required)",
  security: [],
  responses: {
    200: {
      description: "Config",
      content: {
        "application/json": {
          schema: z
            .object({
              authProviders: z.object({ email: z.boolean(), google: z.boolean() }),
              chromeStoreUrl: z.string().nullable(),
              extensionDownload: z.boolean().openapi({
                description: "Whether /downloads/debrief-extension.zip exists on this site",
              }),
              minutesPerUser: z.number().nullable().openapi({ description: "null means no limit" }),
              sentryDsn: z
                .string()
                .nullable()
                .openapi({ description: "Where the website reports errors. null means off" }),
              analytics: z.boolean().openapi({ description: "Whether visits are counted" }),
              release: z.string().nullable().openapi({ description: "Which release is running" }),
            })
            .openapi("PublicConfig"),
        },
      },
    },
  },
});

/** Only fixed words and random ids get in, so nobody's content can be sent by mistake. */
const eventRoute = createRoute({
  method: "post",
  path: "/public/events",
  operationId: "sendEvent",
  tags: ["Account"],
  summary: "Count a step on the website or in the extension (no sign-in required)",
  security: [],
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({
            event: z.enum([...VISITOR_EVENTS, ...USER_EVENTS]),
            visitorId: z.uuid().openapi({ description: "Random, and new on every page load" }),
            page: z.enum(PAGES).optional(),
            name: z
              .enum(NAMES)
              .optional()
              .openapi({ description: "What was clicked, or which part of a page was seen" }),
            reason: z.enum(REASONS).optional(),
            secondsAgo: z
              .int()
              .min(0)
              .max(30 * 86_400)
              .optional()
              .openapi({ description: "For steps kept until the extension was connected" }),
            place: z
              .enum(["setup", "dashboard", "out of time"])
              .optional()
              .openapi({ description: "Which offer to add an AssemblyAI key it was" }),
            source: z
              .string()
              .regex(/^[a-z0-9._-]{1,100}$/)
              .optional()
              .openapi({ description: "The site or campaign that led here, like linkedin.com" }),
            device: z.enum(["phone", "chrome", "other-browser"]).optional(),
          }),
        },
      },
    },
  },
  responses: { 204: { description: "Counted, or analytics is off" } },
});

const isVisitorEvent = (event: string): event is (typeof VISITOR_EVENTS)[number] =>
  (VISITOR_EVENTS as readonly string[]).includes(event);

export const publicRoutes = new OpenAPIHono()
  .openapi(eventRoute, async (c) => {
    if (!env().POSTHOG_KEY) return c.body(null, 204);
    const { event, visitorId, secondsAgo, ...properties } = c.req.valid("json");
    const session = await auth().api.getSession({ headers: c.req.raw.headers });
    if (session) {
      if (event === "signed in") linkVisitor(visitorId, session.user.id);
      track(session.user.id, event, properties, secondsAgo);
    } else if (isVisitorEvent(event)) {
      trackVisitor(visitorId, event, properties);
    }
    return c.body(null, 204);
  })
  .openapi(configRoute, (c) => {
    const e = env();
    return c.json(
      {
        authProviders: {
          email: true,
          google: Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
        },
        chromeStoreUrl: e.CHROME_STORE_URL ?? null,
        extensionDownload: Boolean(
          e.WEB_DIST && existsSync(join(e.WEB_DIST, "downloads/debrief-extension.zip")),
        ),
        minutesPerUser: e.MAX_MINUTES_PER_USER ?? null,
        sentryDsn: e.SENTRY_WEB_DSN ?? null,
        analytics: Boolean(e.POSTHOG_KEY),
        release: e.RAILWAY_DEPLOYMENT_ID ?? null,
      },
      200,
    );
  });
