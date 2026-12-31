import { expect, it } from "vitest";
import { pageOf, sourceOf } from "./analytics";

it.each([
  ["a named link", "?utm_source=LinkedIn", "https://www.google.com/", "linkedin"],
  ["the site that linked here", "", "https://www.linkedin.com/feed/?id=1", "www.linkedin.com"],
  ["an app", "", "android-app://com.linkedin.android/", "com.linkedin.android"],
  ["our own pages", "", "https://debrief.test/help", undefined],
  ["a direct visit", "", "", undefined],
  ["anything that isn't a plain name", "?utm_source=maya@example.com", "", undefined],
])("the source is right for %s", (_, search, referrer, expected) => {
  expect(sourceOf(search, referrer, "debrief.test")).toBe(expected);
});

it.each([
  ["/", "/"],
  ["/settings", "/settings"],
  ["/meetings/11111111-1111-4111-8111-111111111111", "/meetings/one"],
  ["/admin", undefined],
  ["/meetings/a/b", undefined],
])("%s is counted as %s", (path, expected) => {
  expect(pageOf(path)).toBe(expected);
});
