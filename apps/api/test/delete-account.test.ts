import { S3Client } from "@aws-sdk/client-s3";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

const database = drizzle(new PGlite(), { schema });
const enqueue = vi.fn();
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/auth.js", () => ({
  auth: () => ({ api: { getSession: async () => ({ user: { id: "u" } }) } }),
}));
vi.mock("../src/jobs/queue.js", () => ({ enqueue }));
const { createApp } = await import("../src/app.js");
const { sweepDeletedAccount } = await import("../src/services/account.js");
const deleteMe = () => createApp().request("/v1/me", { method: "DELETE" });

/** The pretend storage: every file in it, handed out one per page. */
let files: string[] = [];
let storageDown = false;

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
});
beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  enqueue.mockReset();
  storageDown = false;
  files = ["recordings/u/a.webm", "recordings/u/a.ogg", "recordings/u2/b.webm"];
  vi.spyOn(S3Client.prototype, "send").mockImplementation(async (command) => {
    if (storageDown) throw new Error("storage is down");
    const input = command.input as {
      Prefix?: string;
      Key?: string;
      ContinuationToken?: string;
    };
    if (input.Key) {
      files = files.filter((f) => f !== input.Key);
      return {};
    }
    const found = files.filter(
      (f) => f.startsWith(input.Prefix ?? "") && f > (input.ContinuationToken ?? ""),
    );
    found.sort();
    return {
      Contents: found.slice(0, 1).map((Key) => ({ Key })),
      IsTruncated: found.length > 1,
      NextContinuationToken: found[0],
    };
  });
  await database.delete(schema.user);
  for (const id of ["u", "u2"]) {
    await database.insert(schema.user).values({ id, name: id, email: `${id}@example.com` });
    await database.insert(schema.session).values({
      ...{ id, token: id, userId: id },
      expiresAt: new Date(Date.now() + 60_000),
    });
    await database.insert(schema.assemblyaiKeys).values({ userId: id, encrypted: "x" });
    await database
      .insert(schema.meetings)
      .values({ userId: id, title: "Planning", startedAt: new Date() });
  }
});

it("deletes the account with everything in it, and nobody else's", async () => {
  expect((await deleteMe()).status).toBe(204);
  expect((await database.select().from(schema.user)).map((u) => u.id)).toEqual(["u2"]);
  for (const table of [schema.session, schema.assemblyaiKeys, schema.meetings]) {
    expect((await database.select().from(table)).map((r) => r.userId)).toEqual(["u2"]);
  }
  expect(files).toEqual(["recordings/u2/b.webm"]);
});

it("sweeps up audio that arrives late, or that storage failed to delete", async () => {
  storageDown = true;
  expect((await deleteMe()).status).toBe(204);
  expect(enqueue).toHaveBeenCalledWith(
    "sweep-deleted-account",
    { userId: "u" },
    { startAfter: expect.any(Number) },
  );
  storageDown = false;
  await sweepDeletedAccount("u");
  await sweepDeletedAccount("u");
  expect(files).toEqual(["recordings/u2/b.webm"]);
});

it("keeps everything when the sweep can't be planned", async () => {
  enqueue.mockRejectedValue(new Error("queue is down"));
  expect((await deleteMe()).status).toBe(500);
  expect(await database.select().from(schema.user).where(eq(schema.user.id, "u"))).toHaveLength(1);
  expect(files).toHaveLength(3);
});

it("never sweeps an account that still exists", async () => {
  await sweepDeletedAccount("u");
  expect(files).toHaveLength(3);
});
