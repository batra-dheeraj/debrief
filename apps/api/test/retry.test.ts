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
const enqueue = vi.fn();
vi.mock("../src/jobs/queue.js", () => ({ enqueue }));
const { createApp } = await import("../src/app.js");
const app = createApp();

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
});
beforeEach(() => enqueue.mockReset());

it.each([
  { text: "", language: "en", job: "transcribe", extra: { language: "hi" } },
  { text: "", language: "hi", job: "structure", extra: {} },
  { text: "Hello", language: "en", job: "structure", extra: {} },
])(
  "retrying a '$text' $language transcript queues $job",
  async ({ text, language, job, extra }) => {
    const [m] = await database
      .insert(schema.meetings)
      .values({ userId: "u", title: "M", status: "failed", startedAt: new Date() })
      .returning();
    const meetingId = m?.id ?? "";
    await database.insert(schema.transcripts).values({
      meetingId,
      assemblyaiId: meetingId,
      text,
      language,
      completedAt: new Date(),
    });
    const res = await app.request(`/v1/meetings/${meetingId}/retry`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(enqueue.mock.calls).toEqual([[job, { meetingId, ...extra }]]);
  },
);
