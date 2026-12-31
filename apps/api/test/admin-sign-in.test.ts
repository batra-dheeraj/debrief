import { PGlite } from "@electric-sql/pglite";
import { hashPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

vi.stubEnv("ADMIN_USER_IDS", "boss");
const database = drizzle(new PGlite(), { schema });
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
const { createApp } = await import("../src/app.js");
const app = createApp();

const ORIGIN = "http://localhost:5173";
const post = (path: string, body: object) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify(body),
  });
const signIn = (kind: "auth" | "admin-auth", who: string, password = "password1") =>
  post(`/api/${kind}/sign-in/email`, { email: `${who}@example.com`, password });
const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
const overview = async (headers: Record<string, string>) =>
  (await app.request("/v1/admin/overview", { headers })).status;

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  const password = await hashPassword("password1");
  for (const id of ["boss", "maya"]) {
    await database.insert(schema.user).values({ id, name: id, email: `${id}@example.com` });
    await database.insert(schema.account).values({
      ...{ id: `a-${id}`, accountId: id, userId: id, providerId: "credential", password },
      updatedAt: new Date(),
    });
  }
});
beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("lets the approved account in, until it logs out", async () => {
  const res = await signIn("admin-auth", "boss");
  expect(res.status).toBe(200);
  const cookie = cookieOf(res);
  expect(cookie).toContain("debrief-admin.session_token=");
  expect(await overview({ cookie })).toBe(200);
  const out = await app.request("/api/admin-auth/sign-out", {
    method: "POST",
    headers: { cookie, origin: ORIGIN },
  });
  expect(out.status).toBe(200);
  expect(await overview({ cookie })).toBe(401);
});

it("gives nobody else a session, even with the right password", async () => {
  await database.delete(schema.session);
  const res = await signIn("admin-auth", "maya");
  expect(res.ok).toBe(false);
  expect(cookieOf(res)).not.toMatch(/session_token=[^;\s]/);
  expect((await signIn("admin-auth", "boss", "wrong-password")).ok).toBe(false);
  expect(await database.select().from(schema.session)).toEqual([]);
});

it("doesn't accept the product's session, not even the approved account's", async () => {
  const res = await signIn("auth", "boss");
  expect(res.status).toBe(200);
  const cookie = cookieOf(res);
  const { token } = (await res.json()) as { token: string };
  expect(await overview({ cookie })).toBe(401);
  expect(await overview({ cookie: cookie.replaceAll("better-auth.", "debrief-admin.") })).toBe(401);
  expect(await overview({ authorization: `Bearer ${token}` })).toBe(401);
});

it("lets nobody sign up", async () => {
  const body = { name: "New", email: "new@example.com", password: "password1" };
  expect((await post("/api/admin-auth/sign-up/email", body)).ok).toBe(false);
  expect(await database.select().from(schema.user)).toHaveLength(2);
});
