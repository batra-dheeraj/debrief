import { existsSync } from "node:fs";
import { join } from "node:path";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { env } from "../env.js";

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
              release: z.string().nullable().openapi({ description: "Which release is running" }),
            })
            .openapi("PublicConfig"),
        },
      },
    },
  },
});

export const publicRoutes = new OpenAPIHono().openapi(configRoute, (c) => {
  const e = env();
  return c.json(
    {
      authProviders: { email: true, google: Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET) },
      chromeStoreUrl: e.CHROME_STORE_URL ?? null,
      extensionDownload: Boolean(
        e.WEB_DIST && existsSync(join(e.WEB_DIST, "downloads/debrief-extension.zip")),
      ),
      minutesPerUser: e.MAX_MINUTES_PER_USER ?? null,
      sentryDsn: e.SENTRY_WEB_DSN ?? null,
      release: e.RAILWAY_DEPLOYMENT_ID ?? null,
    },
    200,
  );
});
