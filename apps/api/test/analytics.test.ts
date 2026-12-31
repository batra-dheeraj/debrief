import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

vi.stubEnv("POSTHOG_KEY", "phc_test");
vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
vi.stubEnv("POSTHOG_PROJECT_ID", "42");
const database = drizzle(new PGlite(), { schema });
let signedIn = true;
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession: async () => (signedIn ? { user: { id: "u" } } : null) } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
vi.mock("../src/lib/storage.js", () => ({ deleteRecordingsOf: async () => {} }));
const { createApp } = await import("../src/app.js");
const { stopAnalytics } = await import("../src/lib/analytics.js");
const { sweepDeletedAccount } = await import("../src/services/account.js");
const { structureMeeting } = await import("../src/services/pipeline.js");

const VISITOR = "33333333-3333-4333-8333-333333333333";
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const post = (path: string, body: object) =>
  createApp().request(`/v1${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
/** Everything PostHog received. */
async function sent() {
  await stopAnalytics();
  return fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
}

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
});
beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  signedIn = true;
  vi.stubGlobal("fetch", fetchMock.mockReset());
  fetchMock.mockImplementation(async () => Response.json({}));
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "Maya", email: "maya@example.com" });
});

it("counts a recording without saying what it was about", async () => {
  const res = await post("/meetings", {
    title: "Priya resigns",
    meetCode: "abc-defg-hij",
    participants: [{ name: "Priya" }],
  });
  expect(res.status).toBe(201);
  const events = await sent();
  expect(events).toMatchObject([{ event: "recording started", distinct_id: "u" }]);
  expect(JSON.stringify(events)).not.toMatch(/Priya|abc-defg|Maya|maya@/);
});

it("says at which step a meeting failed, but not the message", async () => {
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "Priya resigns", startedAt: new Date() })
    .returning();
  await structureMeeting(m?.id ?? "");
  const [event] = await sent();
  expect(event).toMatchObject({ event: "meeting failed", distinct_id: "u" });
  expect(event.properties).toEqual({
    ...{ step: "notes", reason: "ExpectedError" },
    $geoip_disable: true,
  });
});

it("keeps visitors anonymous until they sign in, then joins the two", async () => {
  signedIn = false;
  const visit = { visitorId: VISITOR, page: "/", source: "linkedin.com", device: "phone" };
  expect((await post("/public/events", { event: "page viewed", ...visit })).status).toBe(204);
  await post("/public/events", { event: "notes opened", visitorId: VISITOR });
  signedIn = true;
  await post("/public/events", { event: "signed in", visitorId: VISITOR });
  expect(await sent()).toMatchObject([
    {
      event: "page viewed",
      distinct_id: VISITOR,
      properties: { source: "linkedin.com", $process_person_profile: false },
    },
    { event: "$identify", distinct_id: "u", properties: { $anon_distinct_id: VISITOR } },
    { event: "signed in", distinct_id: "u" },
  ]);
});

it.each([
  { event: "page viewed", visitorId: "u" },
  { event: "page viewed", visitorId: VISITOR, page: "/meetings/secret" },
  { event: "page viewed", visitorId: VISITOR, source: "maya@example.com" },
  { event: "made up", visitorId: VISITOR },
  { event: "clicked", visitorId: VISITOR, name: "Priya resigns" },
  { event: "recording refused", visitorId: VISITOR, reason: "Priya resigns" },
  { event: "popup opened", visitorId: VISITOR, secondsAgo: -5 },
  { event: "key saved", visitorId: VISITOR },
  { event: "key offer seen", visitorId: VISITOR, place: "my-secret-key" },
])("turns away anything unexpected: %o", async (body) => {
  expect((await post("/public/events", body)).status).toBe(400);
  expect(await sent()).toEqual([]);
});

it("dates a step that waited for the extension to be connected", async () => {
  await post("/public/events", { event: "extension agreed", visitorId: VISITOR, secondsAgo: 600 });
  const [event] = await sent();
  expect(event).toMatchObject({ event: "extension agreed", distinct_id: "u" });
  expect(event.properties).toEqual({ $geoip_disable: true });
  const age = Date.now() - Date.parse(event.timestamp);
  expect(age).toBeGreaterThanOrEqual(600_000);
  expect(age).toBeLessThan(610_000);
});

it("counts each step to adding a key, but never sends the key", async () => {
  const save = (key: string) =>
    createApp().request("/v1/me/assemblyai-key", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
    });
  await post("/public/events", { event: "key offer seen", visitorId: VISITOR, place: "setup" });
  fetchMock.mockImplementationOnce(async () => new Response("no", { status: 401 }));
  expect((await save("wrong-key")).status).toBe(400);
  fetchMock.mockImplementationOnce(async () => new Response("down", { status: 500 }));
  expect((await save("other-key")).status).toBe(502);
  expect((await save("right-key")).status).toBe(204);
  await createApp().request("/v1/me/assemblyai-key", { method: "DELETE" });
  await stopAnalytics();
  const events = fetchMock.mock.calls
    .filter(([url]) => url.includes("posthog"))
    .map(([, init]) => JSON.parse(String(init.body)));
  expect(events).toMatchObject([
    { event: "key offer seen", distinct_id: "u", properties: { place: "setup" } },
    { event: "key rejected", properties: { reason: "not accepted" } },
    { event: "key rejected", properties: { reason: "no answer" } },
    { event: "key saved", distinct_id: "u" },
    { event: "key removed" },
  ]);
  expect(JSON.stringify(events)).not.toMatch(/(wrong|other|right)-key/);
});

it("keeps working when PostHog is down", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  expect((await post("/meetings", {})).status).toBe(201);
  await stopAnalytics();
});

it("removes a deleted user's analytics, and tries again when that fails", async () => {
  await sweepDeletedAccount("u");
  expect(fetchMock).not.toHaveBeenCalled();
  await database.delete(schema.user);

  fetchMock.mockImplementationOnce(async () => new Response("no", { status: 500 }));
  await expect(sweepDeletedAccount("u")).rejects.toThrow("500");
  fetchMock.mockImplementationOnce(async () => Response.json({ deletion_errors: [{}] }));
  await expect(sweepDeletedAccount("u")).rejects.toThrow("incomplete");
  await sweepDeletedAccount("u");
  const [url, init] = fetchMock.mock.lastCall ?? [];
  expect(url).toBe("https://eu.posthog.com/api/projects/42/persons/bulk_delete/");
  expect(JSON.parse(String(init?.body))).toEqual({ distinct_ids: ["u"], delete_events: true });
});
