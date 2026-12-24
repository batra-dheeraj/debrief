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

const search = async (q: string) => {
  const res = await call("GET", `/meetings?q=${encodeURIComponent(q)}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { items: unknown[] }).items.length;
};

it("finds words in the transcript while they are still being typed", async () => {
  await database
    .insert(schema.transcripts)
    .values({ meetingId: id, assemblyaiId: "t", text: "I will fix the login latency by Friday" });
  expect(await search("latency")).toBe(1);
  expect(await search("laten")).toBe(1);
  expect(await search("friday login")).toBe(1);
  expect(await search("budget")).toBe(0);
  expect(await search("%")).toBe(0);
});

it("ignores characters the database can't store", async () => {
  expect(await search("\0")).toBe(1);
  expect(await search("Fal\0con")).toBe(1);
});
