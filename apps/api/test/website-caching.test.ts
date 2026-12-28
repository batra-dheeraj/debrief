import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";

const dist = mkdtempSync(join(tmpdir(), "debrief-web-"));
mkdirSync(join(dist, "assets"));
writeFileSync(join(dist, "index.html"), "<!doctype html>");
writeFileSync(join(dist, "assets/index-abc12345.js"), "1");
vi.stubEnv("WEB_DIST", dist);
const { createApp } = await import("../src/app.js");
const caching = async (path: string) => {
  const res = await createApp().request(path);
  return [res.status, res.headers.get("cache-control")];
};

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});

it.each(["/", "/meetings", "/index.html"])(
  "checks for a new version when %s opens",
  async (path) => {
    expect(await caching(path)).toEqual([200, "no-cache"]);
  },
);

it("keeps files whose name changes with their content", async () => {
  expect(await caching("/assets/index-abc12345.js")).toEqual([
    200,
    "public, max-age=31536000, immutable",
  ]);
  expect(await caching("/assets/index-gone0000.js")).toEqual([404, null]);
});
