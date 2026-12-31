import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../db/schema.js";

process.env.MAX_MINUTES_PER_USER = "60";
const MIN = 60_000;
const database = drizzle(new PGlite(), { schema });
vi.mock("../db/client.js", () => ({ db: () => database }));
vi.mock("../lib/storage.js", () => ({ getObjectStream: async () => new Uint8Array() }));
const submitTranscript = vi.fn();
const getTranscript = vi.fn();
vi.mock("../lib/assemblyai.js", async (original) => ({
  ...(await original<object>()),
  uploadAudio: async () => "https://audio",
  submitTranscript,
  getTranscript,
}));

const { finishCutMeetings, startTranscription, ingestTranscript } = await import("./pipeline.js");
const { assertHasTime, reserveTime, UsageLimitError, usedMs } = await import("./usage.js");

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
});
let n = 0;
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
  submitTranscript.mockReset().mockImplementation(async () => ({ id: `t${++n}` }));
  getTranscript.mockReset();
});

async function record(durationMs: number) {
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "M", status: "queued", startedAt: new Date(), durationMs })
    .returning();
  if (!m) throw new Error("no meeting");
  await database
    .insert(schema.recordings)
    .values({ meetingId: m.id, storageKey: "k", mimeType: "audio/webm" });
  await startTranscription(m.id);
  const [after] = await database.select().from(schema.meetings).where(eq(schema.meetings.id, m.id));
  return { id: m.id, status: after?.status, error: after?.error };
}

describe("recording limit", () => {
  it("transcribes all of the meeting that runs past the limit, then refuses more", async () => {
    await record(50 * MIN);
    await record(30 * MIN);
    expect(submitTranscript.mock.calls.map(([o]) => o.endAtMs)).toEqual([
      50 * MIN + 5000,
      30 * MIN + 5000,
    ]);
    expect(await usedMs("u")).toBe(80 * MIN);
    const third = await record(MIN);
    expect(third).toMatchObject({
      status: "failed",
      error: expect.stringContaining("add your own AssemblyAI key"),
    });
    expect(submitTranscript).toHaveBeenCalledTimes(2);
    await expect(assertHasTime("u")).rejects.toThrow(UsageLimitError);
  });

  it("stops a recording that was left running", async () => {
    await record(9 * 60 * MIN);
    expect(submitTranscript.mock.calls[0]?.[0].endAtMs).toBe(4 * 60 * MIN + 5000);
    expect(await usedMs("u")).toBe(4 * 60 * MIN);
  });

  it("keeps the time spent when the meeting is deleted", async () => {
    const { id } = await record(20 * MIN);
    await database.delete(schema.meetings).where(eq(schema.meetings.id, id));
    expect(await usedMs("u")).toBe(20 * MIN);
  });

  it("caps the audio when the reported length is too short", async () => {
    await record(-5);
    expect(submitTranscript.mock.calls[0]?.[0].endAtMs).toBe(15_000);
    expect(await usedMs("u")).toBe(10_000);
  });

  it("lets only one of several simultaneous recordings run past the limit", async () => {
    const results = await Promise.allSettled([1, 2, 3].map(() => reserveTime("u", 70 * MIN)));
    expect(results.filter((r) => r.status === "fulfilled").map((r) => r.value)).toEqual([70 * MIN]);
    expect(await usedMs("u")).toBe(70 * MIN);
  });

  it("refunds once when submitting or transcribing fails", async () => {
    submitTranscript.mockRejectedValueOnce(new Error("down"));
    await record(20 * MIN);
    expect(await usedMs("u")).toBe(0);

    await record(20 * MIN);
    getTranscript.mockResolvedValue({ status: "error", error: "bad audio" });
    await ingestTranscript(`t${n}`, vi.fn());
    await ingestTranscript(`t${n}`, vi.fn());
    expect(await usedMs("u")).toBe(0);
  });
});

describe("meetings cut short by the old limit", () => {
  /** A 72-minute meeting with notes for only the 50 minutes that were left. */
  async function cutMeeting() {
    await database.insert(schema.transcriptionUsage).values({ userId: "u", usedMs: 60 * MIN });
    const [m] = await database
      .insert(schema.meetings)
      .values({
        ...{ userId: "u", title: "M", status: "ready" },
        ...{ startedAt: new Date(), durationMs: 72 * MIN },
      })
      .returning();
    const meetingId = m?.id ?? "";
    await database
      .insert(schema.recordings)
      .values({ meetingId, storageKey: "k", mimeType: "audio/webm" });
    await database
      .insert(schema.transcripts)
      .values({ meetingId, assemblyaiId: "cut", reservedMs: 50 * MIN, completedAt: new Date() });
    await database
      .insert(schema.speakers)
      .values({ meetingId, label: "A", displayName: "Speaker A" });
    return meetingId;
  }

  it("transcribes them again in full, once", async () => {
    const meetingId = await cutMeeting();
    const enqueue = vi.fn();
    await finishCutMeetings(enqueue);
    await finishCutMeetings(enqueue);
    expect(enqueue.mock.calls).toEqual([["transcribe", { meetingId }]]);

    await startTranscription(meetingId);
    expect(submitTranscript.mock.calls[0]?.[0].endAtMs).toBe(72 * MIN + 5000);
    expect(await usedMs("u")).toBe(82 * MIN);

    await database.update(schema.meetings).set({ status: "ready" });
    await database.update(schema.transcripts).set({ completedAt: new Date() });
    await finishCutMeetings(enqueue);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("changes nothing when the job can't be queued", async () => {
    await cutMeeting();
    await expect(
      finishCutMeetings(vi.fn().mockRejectedValue(new Error("queue down"))),
    ).rejects.toThrow("queue down");
    expect(await usedMs("u")).toBe(60 * MIN);
    expect((await database.select().from(schema.meetings))[0]?.status).toBe("ready");
  });

  it("leaves meetings with named speakers, and people with their own key, alone", async () => {
    await cutMeeting();
    const enqueue = vi.fn();
    await database.update(schema.speakers).set({ displayName: "Asha" });
    await finishCutMeetings(enqueue);
    await database.update(schema.speakers).set({ displayName: "Speaker A" });
    await database.insert(schema.assemblyaiKeys).values({ userId: "u", encrypted: "x" });
    await finishCutMeetings(enqueue);
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("when language detection hears nothing", () => {
  const empty = (language_code: string) => ({ status: "completed", language_code, utterances: [] });
  const status = async (id: string) =>
    (await database.select().from(schema.meetings).where(eq(schema.meetings.id, id)))[0]?.status;

  it("tries once more in Hindi, on the same allowance", async () => {
    const { id } = await record(20 * MIN);
    const enqueue = vi.fn();
    getTranscript.mockResolvedValue(empty("en"));
    // The webhook and the poller can both report the same transcript.
    await Promise.all([ingestTranscript(`t${n}`, enqueue), ingestTranscript(`t${n}`, enqueue)]);
    expect(enqueue.mock.calls).toEqual([["transcribe", { meetingId: id, language: "hi" }]]);

    await startTranscription(id, true, "hi");
    expect(submitTranscript.mock.calls.map(([o]) => o.language)).toEqual([undefined, "hi"]);
    expect(submitTranscript.mock.calls[1]?.[0].endAtMs).toBe(20 * MIN + 5000);
    expect(await usedMs("u")).toBe(20 * MIN);

    enqueue.mockReset();
    getTranscript.mockResolvedValue(empty("hi"));
    await ingestTranscript(`t${n}`, enqueue);
    expect(enqueue.mock.calls).toEqual([["structure", { meetingId: id }]]);
  });

  it("keeps the meeting in progress when the second try can't be queued", async () => {
    const { id } = await record(MIN);
    getTranscript.mockResolvedValue(empty("en"));
    await expect(
      ingestTranscript(`t${n}`, vi.fn().mockRejectedValue(new Error("queue down"))),
    ).rejects.toThrow("queue down");
    expect(await status(id)).toBe("transcribing");
  });
});
