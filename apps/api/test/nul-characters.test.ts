import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

const database = drizzle(new PGlite(), { schema });
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession: async () => ({ user: { id: "u" } }) } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
const { createApp } = await import("../src/app.js");
const app = createApp();
const call = (method: string, path: string, body?: object) =>
  app.request(`/v1${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });

let id = "";
beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "Falcon", startedAt: new Date(Date.now() - 3 * 3_600_000) })
    .returning();
  id = m?.id ?? "";
});

// Postgres can't store the NUL character, so one in a Meet title used to stop the recording.
it("starts a recording whose details contain characters the database can't store", async () => {
  const res = await call("POST", "/meetings", {
    title: "Fal\0con",
    meetCode: "abc\0",
    participants: [{ name: "Pri\0ya" }],
  });
  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({
    title: "Falcon",
    meetCode: "abc",
    participants: [{ name: "Priya" }],
  });
  const blank = await call("POST", "/meetings", { title: "\0" });
  expect(blank.status).toBe(201);
  expect(await blank.json()).toMatchObject({ title: expect.stringContaining("Meeting on") });
});

it("leaves them out of new names too", async () => {
  const renamed = await call("PATCH", `/meetings/${id}`, { title: "Lau\0nch" });
  expect(await renamed.json()).toMatchObject({ title: "Launch" });
  expect((await call("PATCH", `/meetings/${id}`, { title: "\0" })).status).toBe(400);

  await database
    .insert(schema.speakers)
    .values({ meetingId: id, label: "A", displayName: "Speaker A" });
  const speaker = await call("PATCH", `/meetings/${id}/speakers/A`, { displayName: "Ra\0hul" });
  expect(await speaker.json()).toMatchObject({ displayName: "Rahul" });
});
