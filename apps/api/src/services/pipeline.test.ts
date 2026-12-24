import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../db/schema.js";

const database = drizzle(new PGlite(), { schema });
vi.mock("../db/client.js", () => ({ db: () => database }));
vi.mock("../lib/storage.js", () => ({ getObjectStream: async () => new Uint8Array() }));
vi.mock("../env.js", () => ({
  env: () => ({
    ASSEMBLYAI_API_KEY: "k",
    ASSEMBLYAI_BASE_URL: "https://aai.test",
    ASSEMBLYAI_LLM_BASE_URL: "https://llm.test",
    ASSEMBLYAI_LLM_MODEL: "m",
    NOTES_LLM_PROVIDER: "assemblyai",
  }),
}));
const { restartStuckNotes, startTranscription, structureMeeting } = await import("./pipeline.js");

const NOTES = { title: "T", tldr: "", summary: "", topics: [], keyPoints: [] };
const COMPLETE = { ...NOTES, decisions: [], actionItems: [], openQuestions: [] };
const answer = (notes: object, finish_reason = "stop") =>
  Response.json({ choices: [{ message: { content: JSON.stringify(notes) }, finish_reason }] });
const fetchMock = vi.fn<() => Promise<Response>>();
let id = "";

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", fetchMock.mockReset());
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "M", status: "structuring", startedAt: new Date() })
    .returning();
  id = m?.id ?? "";
  await database
    .insert(schema.recordings)
    .values({ meetingId: id, storageKey: "k", mimeType: "x" });
  await database
    .insert(schema.utterances)
    .values({ meetingId: id, seq: 0, speakerLabel: "A", startMs: 0, endMs: 1, text: "Hi" });
});
const meeting = async () =>
  (await database.select().from(schema.meetings).where(eq(schema.meetings.id, id)))[0];

it("recovers when AssemblyAI is briefly down", async () => {
  fetchMock.mockImplementation(async () => new Response("busy", { status: 503 }));
  await expect(structureMeeting(id, false)).rejects.toThrow("503");
  await expect(startTranscription(id, false)).rejects.toThrow("503");
  expect((await meeting())?.status).not.toBe("failed");

  fetchMock.mockImplementation(async () => answer(COMPLETE));
  await structureMeeting(id, false);
  expect((await meeting())?.status).toBe("ready");
});

it("tells the user once the last attempt fails", async () => {
  fetchMock.mockImplementation(async () => new Response("busy", { status: 503 }));
  await structureMeeting(id, true);
  expect(await meeting()).toMatchObject({
    status: "failed",
    error: expect.stringContaining("503"),
  });
});

it("doesn't keep trying with a rejected key", async () => {
  fetchMock.mockImplementation(async () => new Response("no", { status: 401 }));
  await structureMeeting(id, false);
  expect((await meeting())?.status).toBe("failed");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("never saves notes that were cut off", async () => {
  fetchMock.mockImplementation(async () => answer(COMPLETE, "length"));
  await structureMeeting(id, false);
  expect(await meeting()).toMatchObject({
    status: "failed",
    error: expect.stringContaining("long"),
  });
  expect(await database.select().from(schema.meetingNotes)).toEqual([]);
});

it("restarts notes whose job was lost, once", async () => {
  const enqueue = vi.fn();
  await restartStuckNotes(enqueue);
  expect(enqueue).not.toHaveBeenCalled();
  await database.update(schema.meetings).set({ updatedAt: new Date(Date.now() - 30 * 60_000) });
  await restartStuckNotes(enqueue);
  await restartStuckNotes(enqueue);
  expect(enqueue.mock.calls).toEqual([["structure", { meetingId: id }]]);
});
