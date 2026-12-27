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

it.each([
  ["an unknown meeting id", "2026-01-01T00:00:00Z|x"],
  ["an impossible date", `-200000-01-01T00:00:00Z|${crypto.randomUUID()}`],
  ["nonsense", "nonsense"],
])("starts from the top when the cursor has %s", async (_, cursor) => {
  const res = await call("GET", `/meetings?cursor=${Buffer.from(cursor).toString("base64url")}`);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ items: [{ id }] });
});

it("continues where the last page ended", async () => {
  await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "Newer", startedAt: new Date() });
  const first = (await (await call("GET", "/meetings?limit=1")).json()) as { nextCursor: string };
  const second = await call("GET", `/meetings?limit=1&cursor=${first.nextCursor}`);
  expect(await second.json()).toMatchObject({ items: [{ id }], nextCursor: null });
});
