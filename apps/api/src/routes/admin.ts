import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppEnv } from "../context.js";
import { getOverview } from "../services/admin.js";
import { errorResponses } from "./schemas.js";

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
        hasExtension: count.nullable(),
        connected: count.nullable(),
        recorded: count,
        gotNotes: count,
        openedNotes: count.nullable(),
        recordedAgain: count,
      })
      .openapi({ description: "How far people who signed up in this period have got" }),
    savedKeys: count.openapi({ description: "People with their own AssemblyAI key saved now" }),
    website: z
      .object({
        visits: compared,
        installClicks: count,
        keySteps: z
          .object({ offerSeen: count, offerClicked: count, assemblyaiOpened: count, saved: count })
          .openapi({ description: "How many people took each step to adding their own key" }),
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
  summary: "How the whole product is doing, in totals. Needs the separate admin sign-in",
  security: [{ adminCookie: [] }],
  request: {
    query: z.object({
      days: z.enum(["7", "30", "90"]).default("30"),
      timeZone: z.string().max(64).refine(isTimeZone, "Unknown time zone").default("UTC"),
    }),
  },
  responses: {
    200: { description: "Totals", content: { "application/json": { schema: OverviewSchema } } },
    401: errorResponses[401],
  },
});

export const adminRoutes = new OpenAPIHono<AppEnv>().openapi(overviewRoute, async (c) => {
  const { days, timeZone } = c.req.valid("query");
  return c.json(await getOverview({ days: Number(days), timeZone }), 200);
});
