import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession }, handler: () => new Response(null, { status: 404 }) }),
}));
const enqueue = vi.fn();
vi.mock("../src/jobs/queue.js", () => ({ enqueue }));

const { createApp } = await import("../src/app.js");
const app = createApp();

beforeEach(() => {
  getSession.mockReset();
  enqueue.mockReset();
});

describe("auth", () => {
  it("rejects unauthenticated API calls", async () => {
    getSession.mockResolvedValue(null);
    const res = await app.request("/v1/meetings");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });
});

describe("validation", () => {
  it("returns 400 with a readable error for a bad meeting id", async () => {
    getSession.mockResolvedValue({ user: { id: "u1" } });
    const res = await app.request("/v1/meetings/not-a-uuid");
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/^id:/);
  });
});

describe("AssemblyAI webhook", () => {
  const post = (secret: string, body: unknown) =>
    app.request("/webhooks/assemblyai", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Debrief-Webhook-Secret": secret },
      body: JSON.stringify(body),
    });

  it("rejects a wrong secret", async () => {
    const res = await post("nope", { transcript_id: "t1", status: "completed" });
    expect(res.status).toBe(403);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("enqueues ingestion for a valid call", async () => {
    const res = await post("webhook-secret-123456", { transcript_id: "t1", status: "completed" });
    expect(res.status).toBe(200);
    expect(enqueue).toHaveBeenCalledWith("ingest-transcript", { assemblyaiId: "t1" });
  });
});

describe("docs", () => {
  it("serves the OpenAPI document", async () => {
    const res = await app.request("/openapi.json");
    expect(res.status).toBe(200);
    expect(((await res.json()) as { info: { title: string } }).info.title).toBe("Debrief API");
  });
});
