import { describe, expect, it } from "vitest";
import { meetCodeFromUrl } from "./meet";

describe("meetCodeFromUrl", () => {
  it.each([
    ["https://meet.google.com/abc-defg-hij", "abc-defg-hij"],
    ["https://meet.google.com/abc-defg-hij?authuser=1", "abc-defg-hij"],
    ["https://meet.google.com/", null],
    ["https://meet.google.com/landing", null],
    ["https://evil.com/abc-defg-hij", null],
    ["not a url", null],
    [undefined, null],
  ])("%s → %s", (url, expected) => {
    expect(meetCodeFromUrl(url)).toBe(expected);
  });
});
