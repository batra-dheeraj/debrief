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
    },
    200,
  );
});
