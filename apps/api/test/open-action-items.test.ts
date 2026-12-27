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

it("lists only what this user still has to do, in the order it was said", async () => {
  await database.insert(schema.user).values({ id: "other", name: "O", email: "o@example.com" });
  const [theirs] = await database
    .insert(schema.meetings)
    .values({ userId: "other", title: "Private", startedAt: new Date() })
    .returning();
  const item = (text: string, done = false) => ({ id: text, text, owner: null, due: null, done });
  const data = (actionItems: ReturnType<typeof item>[]) => ({
    title: "T",
    tldr: "",
    summary: "",
    topics: [],
    keyPoints: [],
    decisions: [],
    openQuestions: [],
    actionItems,
  });
  await database.insert(schema.meetingNotes).values([
    { meetingId: id, model: "m", data: data([item("b"), item("finished", true), item("a")]) },
    { meetingId: theirs?.id ?? "", model: "m", data: data([item("secret")]) },
  ]);
  const res = await call("GET", "/action-items");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    items: [
      { ...item("b"), meetingId: id, meetingTitle: "Falcon" },
      { ...item("a"), meetingId: id, meetingTitle: "Falcon" },
    ],
  });
});
