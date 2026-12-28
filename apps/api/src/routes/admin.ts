import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../context.js";
import { getOverview, isAdmin } from "../services/admin.js";
import { errorResponses, security } from "./schemas.js";

const count = z.number().int();
const compared = z.object({
  now: count,
  before: count.openapi({ description: "The same number of days before that" }),
});

const OverviewSchema = z
  .object({
    accounts: compared,
    active: compared.openapi({ description: "People who recorded a meeting" }),
    meetings: compared,
    ready: count,
    failed: count,
    notesSeconds: count.nullable().openapi({ description: "Median time from upload to notes" }),
    daily: z.array(z.object({ day: z.iso.date(), meetings: count })),
    newAccounts: z
      .object({
        total: count,
        recorded: count,
        gotNotes: count,
        openedNotes: count.nullable(),
        recordedAgain: count,
      })
      .openapi({ description: "How far people who signed up in this period have got" }),
    website: z
      .object({
        visits: compared,
        installClicks: count,
        sources: z.array(z.object({ source: z.string().nullable(), visits: count })),
      })
      .nullable()
      .openapi({ description: "null when PostHog is off or can't be read" }),
  })
  .openapi("Overview");

const isTimeZone = (timeZone: string) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone }));
  } catch {
    return false;
  }
};

const overviewRoute = createRoute({
  method: "get",
  path: "/admin/overview",
  operationId: "getOverview",
  tags: ["Admin"],
  summary: "How the whole product is doing, in totals. Only for admins",
  security,
  request: {
    query: z.object({
      days: z.enum(["7", "30", "90"]).default("30"),
      timeZone: z.string().max(64).refine(isTimeZone, "Unknown time zone").default("UTC"),
    }),
  },
  responses: {
    200: { description: "Totals", content: { "application/json": { schema: OverviewSchema } } },
    401: errorResponses[401],
    404: errorResponses[404],
  },
});

export const adminRoutes = new OpenAPIHono<AppEnv>().openapi(overviewRoute, async (c) => {
  // Looks like any unknown address to everyone else.
  if (!isAdmin(c.get("userId"))) throw new HTTPException(404, { message: "Not found" });
  const { days, timeZone } = c.req.valid("query");
  return c.json(await getOverview({ days: Number(days), timeZone }), 200);
});
