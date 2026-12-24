import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

const database = drizzle(new PGlite(), { schema });
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession: async () => ({ user: { id: "u" } }) } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
const getObjectEnd = vi.fn<() => Promise<Uint8Array>>();
vi.mock("../src/lib/storage.js", () => ({
  headObject: async () => ({ size: 100 }),
  getObjectEnd,
  deleteObject: vi.fn(),
}));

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

describe("the length of a recording", () => {
  const complete = async (body: object, mimeType = "audio/webm") => {
    await database.insert(schema.recordings).values({ meetingId: id, storageKey: "k", mimeType });
    await database
      .update(schema.meetings)
      .set({ status: "uploading" })
      .where(eq(schema.meetings.id, id));
    const res = await call("POST", `/meetings/${id}/recording/complete`, body);
    expect(res.status).toBe(200);
    return (await res.json()) as { durationMs: number; startedAt: string; endedAt: string };
  };
  // One cluster at 0 s whose only block is at 14 s.
  const FOURTEEN_SECONDS = new Uint8Array([
    ...[0x1f, 0x43, 0xb6, 0x75, 0x8a, 0xe7, 0x81, 0x00],
    ...[0xa3, 0x85, 0x81, 14_000 >> 8, 14_000 & 0xff, 0x80, 0xaa],
  ]);

  it("comes from the audio when the upload is retried hours later", async () => {
    getObjectEnd.mockResolvedValue(FOURTEEN_SECONDS);
    const m = await complete({ endedAt: new Date().toISOString() });
    expect(m.durationMs).toBe(14_000);
    expect(Date.parse(m.endedAt) - Date.parse(m.startedAt)).toBe(14_000);
  });

  it("is what the extension measured, when it says", async () => {
    getObjectEnd.mockResolvedValue(FOURTEEN_SECONDS);
    expect(
      (await complete({ endedAt: new Date().toISOString(), durationMs: 20_000 })).durationMs,
    ).toBe(20_000);
  });

  it("falls back to the clock when the audio can't be read", async () => {
    getObjectEnd.mockRejectedValue(new Error("storage is down"));
    expect((await complete({ endedAt: new Date().toISOString() })).durationMs).toBeGreaterThan(
      3_599_000 * 3,
    );
  });
});
