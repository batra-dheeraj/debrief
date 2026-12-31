import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

vi.stubEnv("POSTHOG_KEY", "phc_test");
vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
vi.stubEnv("POSTHOG_PROJECT_ID", "42");
const asked: unknown[] = [];
const database = drizzle(new PGlite(), {
  schema,
  logger: { logQuery: (query, params) => asked.push(query, params) },
});
let userId: string | null = "boss";
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/admin-auth.js", () => ({
  isAdmin: (id: string) => ["boss", "second"].includes(id),
  adminAuth: () => ({ api: { getSession: async () => userId && { user: { id: userId } } } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
const { createApp } = await import("../src/app.js");

const NOW = new Date("2026-12-20T20:00:00Z"); // Already the 21st in India.
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const get = (path: string) => createApp().request(`/v1${path}`);
const person = (id: string, createdAt: string) => ({
  ...{ id, name: `Name of ${id}`, email: `${id}@example.com` },
  createdAt: new Date(createdAt),
});
async function meeting(userId: string, startedAt: string, status: "ready" | "failed") {
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId, title: "Secret plan", status, startedAt: new Date(startedAt) })
    .returning();
  return m?.id ?? "";
}

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  userId = "boss";
  vi.stubGlobal("fetch", fetchMock.mockReset());
  fetchMock.mockImplementation(async (_url, init) => {
    const { query } = JSON.parse(String(init.body)).query;
    if (query.includes("notes opened")) {
      return Response.json({
        results: [
          ["new", "notes opened"],
          ["new", "extension connected"],
          ["idle", "extension found"],
          ["old", "notes opened"],
        ],
      });
    }
    if (query.includes("key offer seen")) return Response.json({ results: [[6, 3, 2, 1]] });
    if (query.includes("group by source")) {
      return Response.json({
        results: [
          ["linkedin", 5],
          ["", 3],
        ],
      });
    }
    return Response.json({ results: [[8, 2, 4]] });
  });
  await database.delete(schema.user);
  await database
    .insert(schema.user)
    .values([
      person("boss", "2026-01-01T00:00:00Z"),
      person("old", "2026-12-10T00:00:00Z"),
      person("new", "2026-12-18T00:00:00Z"),
      person("idle", "2026-12-19T00:00:00Z"),
    ]);
});

it.each([null, "new"])("is closed to %s", async (id) => {
  userId = id;
  expect((await get("/admin/overview")).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("adds up the period and the one before, in the reader's days", async () => {
  const first = await meeting("new", "2026-12-18T10:00:00Z", "ready");
  await database.insert(schema.recordings).values({
    ...{ meetingId: first, storageKey: "k", mimeType: "audio/webm" },
    uploadedAt: new Date("2026-12-18T11:00:00Z"),
  });
  await database.insert(schema.meetingNotes).values({
    ...{ meetingId: first, model: "test", createdAt: new Date("2026-12-18T11:01:30Z") },
    data: {} as never,
  });
  await meeting("new", "2026-12-20T19:00:00Z", "failed"); // 21 December in India.
  await meeting("old", "2026-12-14T18:00:00Z", "ready"); // 14 December: the week before.

  await database.insert(schema.assemblyaiKeys).values({ userId: "old", encrypted: "x" });

  asked.length = 0;
  const res = await get("/admin/overview?days=7&timeZone=Asia/Calcutta");
  // Chrome still uses this old name, which the live database doesn't know.
  expect(JSON.stringify(asked)).not.toContain("Calcutta");
  const body = await res.json();
  expect(body).toEqual({
    accounts: { now: 2, before: 1 },
    active: { now: 1, before: 1 },
    meetings: { now: 2, before: 1 },
    ...{ ready: 1, failed: 1, notesSeconds: 90 },
    daily: [15, 16, 17, 18, 19, 20, 21].map((d) => ({
      day: `2026-12-${d}`,
      meetings: d === 18 || d === 21 ? 1 : 0,
    })),
    newAccounts: {
      total: 2,
      hasExtension: 2,
      connected: 1,
      recorded: 1,
      gotNotes: 1,
      openedNotes: 1,
      recordedAgain: 1,
    },
    savedKeys: 1,
    website: {
      keySteps: { offerSeen: 6, offerClicked: 3, assemblyaiOpened: 2, saved: 1 },
      visits: { now: 8, before: 2 },
      installClicks: 4,
      sources: [
        { source: "linkedin", visits: 5 },
        { source: null, visits: 3 },
      ],
    },
  });
  expect(JSON.stringify(body)).not.toMatch(/Secret|Name of|example\.com/);
  // Midnight on 15 December in India.
  const since = Date.parse("2026-12-14T18:30:00Z") / 1000;
  expect(String(fetchMock.mock.calls[0]?.[1].body)).toContain(String(since));
});

it("starts each day at local midnight when the clocks change", async () => {
  vi.setSystemTime("2026-11-03T12:00:00Z"); // New York left summer time on 1 November.
  await meeting("boss", "2026-10-31T03:59:00Z", "ready"); // Still the 30th.
  await meeting("boss", "2026-11-02T04:30:00Z", "ready"); // Still the 1st.
  const body = await (await get("/admin/overview?days=7&timeZone=America/New_York")).json();
  const { daily } = body as { daily: { day: string; meetings: number }[] };
  expect(daily.filter((d) => d.meetings).map((d) => d.day)).toEqual(["2026-10-30", "2026-11-01"]);
  expect(daily.at(-1)?.day).toBe("2026-11-03");
  vi.setSystemTime(NOW);
});

it("still shows our own numbers when PostHog can't be read", async () => {
  fetchMock.mockImplementation(async () => new Response("no", { status: 403 }));
  const res = await get("/admin/overview");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    accounts: { now: 3 },
    website: null,
    newAccounts: { hasExtension: null, connected: null, openedNotes: null },
  });
});

it.each(["days=5", "timeZone=Mars/Base", "timeZone=UTC'--"])("turns away %s", async (query) => {
  expect((await get(`/admin/overview?${query}`)).status).toBe(400);
});
