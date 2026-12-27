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

it("can't be made blank", async () => {
  expect((await call("PATCH", `/meetings/${id}`, { title: "   " })).status).toBe(400);
  const renamed = await call("PATCH", `/meetings/${id}`, { title: " Launch " });
  expect(await renamed.json()).toMatchObject({ title: "Launch" });
});

it("fall back to the date, so a blank one never stops a recording", async () => {
  const res = await call("POST", "/meetings", { title: "  " });
  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({ title: expect.stringContaining("Meeting on") });
});
