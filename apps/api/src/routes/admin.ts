import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { isAdmin } from "../admin-auth.js";
import type { AppEnv } from "../context.js";
import { deleteAccount } from "../services/account.js";
import { getOverview, getPeople } from "../services/admin.js";
import { errorResponse, errorResponses } from "./schemas.js";

const count = z.number().int();
const compared = z.object({
  now: count,
  before: count.openapi({ description: "The same number of days before that" }),
});

const steps = z.array(count);

const OverviewSchema = z
  .object({
    active: z
      .object({ day: compared, week: compared, month: compared })
      .openapi({ description: "Different people who used Debrief in the last 1, 7 and 30 days" }),
    accounts: compared,
    daily: z
      .array(
        z.object({ day: z.iso.date(), day1: count, day7: count, day30: count, meetings: count }),
      )
      .openapi({ description: "Active people in the 1, 7 and 30 days ending on each day" }),
    funnels: z
      .object({
        overall: z
          .array(count.nullable())
          .openapi({ description: "visited, signed up, recorded, got notes" }),
        recording: steps.openapi({ description: "started, uploaded, transcribed, notes ready" }),
        website: steps
          .nullable()
          .openapi({ description: "visited, opened sign-up, started it, signed up" }),
        setup: steps.nullable().openapi({
          description: "opened setup, has the extension, connected it, recorded, got notes",
        }),
        notes: steps
          .nullable()
          .openapi({ description: "got notes, opened them, used them, recorded again" }),
        key: steps.nullable().openapi({
          description: "saw the offer, clicked it, saw the steps, opened AssemblyAI, saved a key",
        }),
      })
      .openapi({ description: "How many took each step. null when PostHog can't be read" }),
    retention: z
      .array(
        z.object({
          week: z.iso.date().openapi({ description: "First day of the week they joined in" }),
          people: count,
          returned: z.array(z.object({ of: count, back: count })),
        }),
      )
      .openapi({ description: "Active again the next day, then in each week after joining" }),
    stuck: z
      .array(z.object({ event: z.string(), detail: z.string().nullable(), people: count }))
      .nullable()
      .openapi({ description: "What stopped people, most common first" }),
    savedKeys: count.openapi({ description: "People with their own AssemblyAI key saved now" }),
    ready: count,
    failed: count,
    notesSeconds: count.nullable().openapi({ description: "Median time from upload to notes" }),
    website: z
      .object({
        visits: count,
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

const PersonSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    joinedAt: z.iso.datetime(),
    recorded: count.openapi({ description: "Meetings they have now" }),
    ready: count.openapi({ description: "Of those, how many have notes" }),
    lastRecordedAt: z.iso.datetime().nullable(),
    ownKey: z.boolean().openapi({ description: "Has their own AssemblyAI key saved" }),
    isAdmin: z.boolean().openapi({ description: "Can't be deleted here, and isn't counted" }),
  })
  .openapi("Person");

const peopleRoute = createRoute({
  method: "get",
  path: "/admin/people",
  operationId: "getPeople",
  tags: ["Admin"],
  summary: "Everyone with an account, newest first. Needs the separate admin sign-in",
  security: [{ adminCookie: [] }],
  responses: {
    200: {
      description: "People",
      content: { "application/json": { schema: z.object({ items: z.array(PersonSchema) }) } },
    },
    401: errorResponses[401],
  },
});

const deletePersonRoute = createRoute({
  method: "delete",
  path: "/admin/people/{id}",
  operationId: "deletePerson",
  tags: ["Admin"],
  summary: "Permanently delete an account and everything in it",
  security: [{ adminCookie: [] }],
  request: { params: z.object({ id: z.string().max(64) }) },
  responses: {
    204: { description: "Deleted" },
    401: errorResponses[401],
    409: errorResponse("An admin account"),
  },
});

export const adminRoutes = new OpenAPIHono<AppEnv>()
  .openapi(deletePersonRoute, async (c) => {
    const { id } = c.req.valid("param");
    if (isAdmin(id)) return c.json({ error: "An admin account can’t be deleted here" }, 409);
    await deleteAccount(id);
    return c.body(null, 204);
  })
  .openapi(peopleRoute, async (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({ items: await getPeople() }, 200);
  })
  .openapi(overviewRoute, async (c) => {
    const { days, timeZone } = c.req.valid("query");
    return c.json(await getOverview({ days: Number(days), timeZone }), 200);
  });
