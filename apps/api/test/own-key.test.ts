import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

process.env.MAX_MINUTES_PER_USER = "60";
const MIN = 60_000;
const OWN = "own-key-1234";
const DEBRIEF = "test-key";

const database = drizzle(new PGlite(), { schema });
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession: async () => ({ user: { id: "u" } }) } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
vi.mock("../src/lib/storage.js", () => ({ getObjectStream: async () => new Uint8Array() }));
const { createApp } = await import("../src/app.js");
const { startTranscription, ingestTranscript, structureMeeting } = await import(
  "../src/services/pipeline.js"
);
const { getOwnKey, saveOwnKey } = await import("../src/services/own-key.js");
const { usedMs } = await import("../src/services/usage.js");
const app = createApp();
const call = (method: string, path: string, body?: object) =>
  app.request(`/v1${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });

/** What the pretend AssemblyAI got: which key, and for what. */
let calls: { key: string; path: string; body: string }[] = [];
/** Keys that are refused, by the start of the path they are refused for. */
let refused: Record<string, { path: string; status: number; error: string }> = {};
const NO_CREDIT = "Your current account balance is negative. Please top up to continue.";
const NOTES = {
  ...{ title: "T", tldr: "", summary: "", topics: [], keyPoints: [] },
  ...{ decisions: [], actionItems: [], openQuestions: [] },
};
const keysFor = (path: string) => calls.filter((c) => c.path === path).map((c) => c.key);

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
});
let n = 0;
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls = [];
  refused = {};
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const key = new Headers(init.headers).get("authorization") ?? "";
    calls.push({ key, path, body: String(init.body) });
    const no = refused[key];
    if (no && path.startsWith(no.path)) return Response.json({ error: no.error }, no);
    if (path === "/v2/upload") return Response.json({ upload_url: "https://audio" });
    if (path.endsWith("/chat/completions")) {
      return Response.json({ choices: [{ message: { content: JSON.stringify(NOTES) } }] });
    }
    if (init.method === "POST") return Response.json({ id: `t${++n}` });
    return Response.json({
      id: `t${n}`,
      status: "completed",
      utterances: [{ speaker: "A", start: 0, end: 1, text: "Hi" }],
    });
  });
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
});

const useUp = (minutes: number) =>
  database.insert(schema.transcriptionUsage).values({ userId: "u", usedMs: minutes * MIN });
const read = async (id: string) =>
  (await database.select().from(schema.meetings).where(eq(schema.meetings.id, id)))[0];
async function record(minutes: number) {
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "M", startedAt: new Date(), durationMs: minutes * MIN })
    .returning();
  const id = m?.id ?? "";
  await database
    .insert(schema.recordings)
    .values({ meetingId: id, storageKey: "k", mimeType: "audio/webm" });
  await startTranscription(id);
  return id;
}

describe("saving a key", () => {
  const ends = async () =>
    ((await (await call("GET", "/stats")).json()) as { ownKeyEnd: string }).ownKeyEnd;

  it("checks it, encrypts it and only ever shows its end", async () => {
    expect((await call("PUT", "/me/assemblyai-key", { key: ` ${OWN} ` })).status).toBe(204);
    expect(calls).toMatchObject([{ key: OWN, path: "/v2/transcript" }]);
    const [row] = await database.select().from(schema.assemblyaiKeys);
    expect(Buffer.from(row?.encrypted ?? "", "base64").toString("latin1")).not.toContain(OWN);
    expect(await getOwnKey("u")).toBe(OWN);
    expect(await ends()).toBe("1234");
    expect((await call("DELETE", "/me/assemblyai-key")).status).toBe(204);
    expect(await ends()).toBeNull();
  });

  it("refuses a wrong key, and says when AssemblyAI is down", async () => {
    refused[OWN] = { path: "/", status: 401, error: "invalid" };
    expect((await call("PUT", "/me/assemblyai-key", { key: OWN })).status).toBe(400);
    expect((await call("PUT", "/me/assemblyai-key", { key: "a\nb" })).status).toBe(400);
    refused[OWN] = { path: "/", status: 503, error: "busy" };
    expect((await call("PUT", "/me/assemblyai-key", { key: OWN })).status).toBe(502);
    expect(await getOwnKey("u")).toBeUndefined();
  });

  it("can't be read from another account's row", async () => {
    await saveOwnKey("u", OWN);
    await database.insert(schema.user).values({ id: "v", name: "V", email: "v@example.com" });
    const [row] = await database.select().from(schema.assemblyaiKeys);
    await database
      .insert(schema.assemblyaiKeys)
      .values({ userId: "v", encrypted: row?.encrypted ?? "" });
    expect(await getOwnKey("v")).toBeUndefined();
  });
});

describe("out of minutes", () => {
  it("records again once a key is saved", async () => {
    await useUp(60);
    const refusal = await call("POST", "/meetings", {});
    expect(refusal.status).toBe(403);
    expect(await refusal.text()).toContain("own AssemblyAI key");
    await saveOwnKey("u", OWN);
    expect((await call("POST", "/meetings", {})).status).toBe(201);
  });

  it("uses Debrief's minutes first, then the user's key for the whole recording", async () => {
    await saveOwnKey("u", OWN);
    await useUp(30);
    await record(20);
    expect(keysFor("/v2/transcript")).toEqual([DEBRIEF]);
    // Ten minutes are left, which would have cut this one short.
    const id = await record(25);
    expect(keysFor("/v2/upload")).toEqual([DEBRIEF, OWN]);
    expect(keysFor("/v2/transcript")).toEqual([DEBRIEF, OWN]);
    expect(calls.at(-1)?.body).not.toContain("audio_end_at");
    expect(await usedMs("u")).toBe(50 * MIN);

    await ingestTranscript(`t${n}`, vi.fn());
    expect(calls.at(-1)).toMatchObject({ key: OWN, path: `/v2/transcript/t${n}` });
    expect((await read(id))?.status).toBe("structuring");
  });

  it("asks for a new key when the user's is refused or gone", async () => {
    await useUp(60);
    await saveOwnKey("u", OWN);
    const id = await record(5);
    await database.delete(schema.assemblyaiKeys);
    await ingestTranscript(`t${n}`, vi.fn());
    const failed = { status: "failed", error: expect.stringContaining("own AssemblyAI key") };
    expect(await read(id)).toMatchObject(failed);

    await saveOwnKey("u", OWN);
    refused[OWN] = { path: "/v2/transcript", status: 400, error: NO_CREDIT };
    expect(await read(await record(5))).toMatchObject(failed);
  });
});

describe("when Debrief's own account is out of credit", () => {
  beforeEach(() => {
    refused[DEBRIEF] = { path: "/", status: 400, error: NO_CREDIT };
  });

  it("asks for a key, then uses it without taking minutes", async () => {
    const id = await record(5);
    expect(await read(id)).toMatchObject({
      status: "failed",
      error: expect.stringContaining("own AssemblyAI key"),
    });
    await saveOwnKey("u", OWN);
    await startTranscription(id);
    expect(keysFor("/v2/transcript")).toEqual([OWN]);
    expect((await read(id))?.status).toBe("transcribing");
    expect(await usedMs("u")).toBe(0);

    await ingestTranscript(`t${n}`, vi.fn());
    await structureMeeting(id);
    expect((await read(id))?.status).toBe("ready");
    expect(keysFor("/v1/chat/completions")).toEqual([OWN]);
  });
});

it("writes notes on Debrief's account when the user's credit doesn't cover them", async () => {
  await useUp(60);
  await saveOwnKey("u", OWN);
  const id = await record(5);
  await ingestTranscript(`t${n}`, vi.fn());
  refused[OWN] = { path: "/v1/chat", status: 400, error: "Not on the free plan" };
  await structureMeeting(id);
  expect(keysFor("/v1/chat/completions")).toEqual([OWN, DEBRIEF]);
  expect((await read(id))?.status).toBe("ready");
});
