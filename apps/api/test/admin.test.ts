import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

vi.stubEnv("POSTHOG_KEY", "phc_test");
vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
vi.stubEnv("POSTHOG_PROJECT_ID", "42");
vi.stubEnv("ADMIN_USER_IDS", "boss,second");
const RECENT = Date.parse("2027-01-02T00:00:00Z") / 1000;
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
const enqueue = vi.fn();
vi.mock("../src/jobs/queue.js", () => ({ enqueue }));
const deleteRecordingsOf = vi.fn(async () => {});
vi.mock("../src/lib/storage.js", async (original) => ({
  ...(await original<object>()),
  deleteRecordingsOf,
}));
type Overview = Awaited<ReturnType<typeof import("../src/services/admin.js").getOverview>>;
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
    if (query.includes("as did")) {
      return Response.json({
        results: [
          ["visitor-1", ["page /", "page /signup", "sign-up started"], "linkedin", RECENT],
          ["visitor-2", ["page /", "install clicked"], "linkedin", RECENT],
          ["visitor-3", ["page /signup"], null, RECENT],
          // Our own testing, from before visits counted.
          ["visitor-0", ["page /"], null, RECENT - 7 * 86_400],
          ["boss", ["page /", "page /signup"], null, RECENT],
          // Signed in already, so neither is a visit.
          ["new", ["page /", "setup opened", "extension connected", "notes opened"], null],
          ["idle", ["setup opened", "extension found", "key offer seen", "key saved"], null],
          ["old", ["notes opened", "searched", "key offer seen", "key offer clicked"], null],
        ],
      });
    }
    if (query.includes("as days")) {
      const today = Number(query.match(/\[([^\]]*)\]/)?.[1]?.split(", ").length) - 1;
      return Response.json({
        results: [
          ["visitor-1", [today]],
          ["idle", [today - 1, today]],
          ["old", [today - 9]],
        ],
      });
    }
    return Response.json({
      results: [
        ["microphone blocked", "", ["new", "visitor-1", "boss"]],
        ["connection failed", "no answer from extension", ["old"]],
        ["upload failed", "", ["boss"]],
      ],
    });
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
  expect((await get("/admin/people")).status).toBe(401);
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

  await database.insert(schema.assemblyaiKeys).values([
    { userId: "old", encrypted: "x" },
    { userId: "boss", encrypted: "x" },
  ]);
  // The admin's own recording counts nowhere.
  await meeting("boss", "2026-12-20T19:00:00Z", "ready");

  asked.length = 0;
  const res = await get("/admin/overview?days=7&timeZone=Asia/Calcutta");
  // Chrome still uses this old name, which the live database doesn't know.
  expect(JSON.stringify(asked)).not.toContain("Calcutta");
  const body = await res.json();
  expect(body).toMatchObject({
    // Today: "new" recorded and "idle" opened Debrief. Yesterday: only "idle".
    active: {
      day: { now: 2, before: 1 },
      week: { now: 2, before: 1 },
      month: { now: 3, before: 0 },
    },
    accounts: { now: 2, before: 1 },
    ...{ ready: 1, failed: 1, notesSeconds: 90, savedKeys: 1 },
    funnels: {
      overall: [3, 2, 1, 1],
      recording: [2, 1, 0, 0],
      website: [3, 2, 1, 2],
      setup: [2, 2, 1, 1, 1],
      // "old" got notes the week before, so only "new" counts.
      notes: [1, 1, 0, 0],
      // "idle" saved a key without clicking the offer, so they aren't in the last step.
      key: [2, 1, 0, 0, 0],
    },
    stuck: [
      { event: "microphone blocked", detail: null, people: 2 },
      { event: "connection failed", detail: "no answer from extension", people: 1 },
    ],
    website: {
      visits: 3,
      installClicks: 1,
      sources: [
        { source: "linkedin", visits: 2 },
        { source: null, visits: 1 },
      ],
    },
  });
  const { daily, retention } = body as Overview;
  expect(daily.map((d) => d.day)).toEqual([15, 16, 17, 18, 19, 20, 21].map((d) => `2026-12-${d}`));
  expect(daily.map((d) => d.day1)).toEqual([0, 0, 0, 1, 0, 1, 2]);
  expect(daily.map((d) => d.meetings)).toEqual([0, 0, 0, 1, 0, 0, 1]);
  // "old" joined on the 10th and came back on the 12th, not the 11th. Their week 1 runs
  // until the 23rd, so it isn't counted yet.
  expect(retention.at(-2)).toMatchObject({ week: "2026-12-08", people: 1 });
  expect(retention.at(-2)?.returned.slice(0, 2)).toEqual([
    { of: 1, back: 0 },
    { of: 0, back: 0 },
  ]);
  // "new" and "idle" joined on the 18th and 19th; only "idle" was here the day after.
  expect(retention.at(-1)).toMatchObject({ week: "2026-12-15", people: 2 });
  expect(retention.at(-1)?.returned[0]).toEqual({ of: 2, back: 1 });
  expect(JSON.stringify(body)).not.toMatch(/Secret|Name of|example\.com/);
  // Midnight on 15 December in India.
  const since = Date.parse("2026-12-14T18:30:00Z") / 1000;
  expect(String(fetchMock.mock.calls[0]?.[1].body)).toContain(String(since));
});

it("starts each day at local midnight when the clocks change", async () => {
  vi.setSystemTime("2026-11-03T12:00:00Z"); // New York left summer time on 1 November.
  await meeting("old", "2026-10-31T03:59:00Z", "ready"); // Still the 30th.
  await meeting("old", "2026-11-02T04:30:00Z", "ready"); // Still the 1st.
  const body = await (await get("/admin/overview?days=7&timeZone=America/New_York")).json();
  const { daily } = body as { daily: { day: string; meetings: number }[] };
  expect(daily.filter((d) => d.meetings).map((d) => d.day)).toEqual(["2026-10-30", "2026-11-01"]);
  expect(daily.at(-1)?.day).toBe("2026-11-03");
  vi.setSystemTime(NOW);
});

it("counts someone who came back in the week after joining", async () => {
  await database.insert(schema.user).values(person("back", "2026-12-01T06:00:00Z"));
  await meeting("back", "2026-12-09T06:00:00Z", "ready"); // Day 8.
  const { retention } = (await (await get("/admin/overview?days=7")).json()) as Overview;
  const week = retention.find((w) => w.people && w.returned[1]?.of);
  expect(week?.returned.slice(0, 3)).toEqual([
    { of: 1, back: 0 },
    { of: 1, back: 1 },
    { of: 0, back: 0 },
  ]);
});

it("still shows our own numbers when PostHog can't be read", async () => {
  fetchMock.mockImplementation(async () => new Response("no", { status: 403 }));
  const res = await get("/admin/overview");
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    accounts: { now: 3 },
    website: null,
    stuck: null,
    funnels: { overall: [null, 3, 0, 0], website: null, setup: null, notes: null, key: null },
  });
});

it.each(["days=5", "timeZone=Mars/Base", "timeZone=UTC'--"])("turns away %s", async (query) => {
  expect((await get(`/admin/overview?${query}`)).status).toBe(400);
});

it("lists everyone who signed up, newest first, with nothing from their meetings", async () => {
  await meeting("new", "2026-12-18T10:00:00Z", "ready");
  await meeting("new", "2026-12-20T19:00:00Z", "failed");
  await database.insert(schema.assemblyaiKeys).values({ userId: "old", encrypted: "sealed" });
  const res = await get("/admin/people");
  const { items } = (await res.json()) as { items: { email: string }[] };
  expect(items.map((p) => p.email)).toEqual(
    ["idle", "new", "old", "boss"].map((id) => `${id}@example.com`),
  );
  expect(items[1]).toEqual({
    ...{ id: "new", name: "Name of new", email: "new@example.com" },
    ...{
      joinedAt: "2026-12-18T00:00:00.000Z",
      recorded: 2,
      ready: 1,
      ownKey: false,
      isAdmin: false,
    },
    lastRecordedAt: "2026-12-20T19:00:00.000Z",
  });
  expect(items[2]).toMatchObject({ recorded: 0, lastRecordedAt: null, ownKey: true });
  expect(JSON.stringify(items)).not.toMatch(/Secret|sealed/);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("deletes an account for good, but never an admin's", async () => {
  const id = await meeting("old", "2026-12-14T18:00:00Z", "ready");
  const remove = (who: string) =>
    createApp().request(`/v1/admin/people/${who}`, { method: "DELETE" });
  const left = async () => (await database.select().from(schema.user)).map((u) => u.id).sort();

  userId = "new"; // Signed in, but not an admin.
  expect((await remove("old")).status).toBe(401);
  userId = "boss";
  expect((await remove("boss")).status).toBe(409);
  expect((await remove("second")).status).toBe(409);
  expect(await left()).toEqual(["boss", "idle", "new", "old"]);

  expect((await remove("old")).status).toBe(204);
  expect(await left()).toEqual(["boss", "idle", "new"]);
  expect((await database.select().from(schema.meetings)).map((m) => m.id)).not.toContain(id);
  expect(deleteRecordingsOf).toHaveBeenCalledExactlyOnceWith("old");
  // Clears late uploads and their PostHog history.
  expect(enqueue).toHaveBeenCalledWith(
    "sweep-deleted-account",
    { userId: "old" },
    { startAfter: 7200 },
  );
});
