import { expect, it } from "vitest";
import { designToken } from "./design";

it("reads brand values from the design system", () => {
  expect(designToken("danger")).toMatch(/^#[0-9a-f]{6}$/);
  expect(() => designToken("missing")).toThrow("--missing");
});
