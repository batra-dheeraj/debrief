import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it, vi } from "vitest";
import * as schema from "../src/db/schema.js";

vi.stubEnv("POSTHOG_KEY", "phc_test");
vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
vi.stubEnv("POSTHOG_PROJECT_ID", "42");
const database = drizzle(new PGlite(), { schema });
vi.mock("../src/db/client.js", () => ({ db: () => database }));
vi.mock("../src/jobs/queue.js", () => ({ enqueue: vi.fn() }));
const { createApp } = await import("../src/app.js");
const { stopAnalytics } = await import("../src/lib/analytics.js");

it("counts a new account by its random id, without the name or email", async () => {
  await migrate(database, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal(
    "fetch",
    fetchMock.mockImplementation(async () => Response.json({})),
  );
  const res = await createApp().request("http://localhost:8787/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:5173" },
    body: JSON.stringify({ name: "Maya", email: "maya@example.com", password: "password1" }),
  });
  expect(res.status).toBe(200);
  await stopAnalytics();
  const [user] = await database.select().from(schema.user);
  const events = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  expect(events).toMatchObject([
    { event: "account created", distinct_id: user?.id, properties: { method: "email" } },
  ]);
  expect(JSON.stringify(events)).not.toMatch(/maya/i);
});
