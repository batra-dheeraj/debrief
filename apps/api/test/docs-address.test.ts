import { expect, it, vi } from "vitest";

vi.stubEnv("PUBLIC_API_URL", "https://debrief.example");
const { createApp } = await import("../src/app.js");

it("the public docs show the address the site runs on, not a developer's computer", async () => {
  const spec = await (await createApp().request("/openapi.json")).text();
  expect(JSON.parse(spec).servers).toEqual([{ url: "https://debrief.example" }]);
  expect(spec).not.toContain("localhost");
});
