import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getOpenApiDocument } from "../src/app.js";

describe("OpenAPI spec", () => {
  const doc = getOpenApiDocument();
  const operations = Object.values(doc.paths ?? {}).flatMap((p) =>
    Object.values(p as Record<string, { operationId?: string; security?: unknown[] }>),
  );

  it("gives every operation a unique operationId and explicit security", () => {
    const ids = operations.map((o) => o.operationId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(operations.every((o) => Array.isArray(o.security))).toBe(true);
    const open = operations.filter((o) => o.security?.length === 0).map((o) => o.operationId);
    expect(open).toEqual(["sendEvent", "getPublicConfig"]);
  });

  it("matches the committed packages/openapi/openapi.json (run `pnpm gen`)", () => {
    const committed = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../../../packages/openapi/openapi.json"), "utf8"),
    );
    expect(committed).toEqual(JSON.parse(JSON.stringify(doc)));
  });
});
