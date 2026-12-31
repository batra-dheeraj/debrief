import type { Overview } from "@debrief/api-client";
import { expect, type Route, test } from "@playwright/test";
import { expectNoSidewaysScroll, fakeApi } from "./fake-api";

const overview = (days: number): Overview => ({
  active: {
    day: { now: 9, before: 7 },
    week: { now: 21, before: 16 },
    month: { now: 38, before: 19 },
  },
  accounts: { now: 48, before: 22 },
  daily: Array.from({ length: days }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 29 - days + 1 + i)).toISOString().slice(0, 10),
    day1: 2 + ((i * 7) % 5) + Math.floor((i / days) * 4),
    day7: 9 + Math.floor((i / days) * 12),
    day30: 19 + Math.floor((i / days) * 19),
    meetings: (i * 7) % 5,
  })),
  funnels: {
    overall: [412, 48, 26, 24],
    recording: [64, 61, 58, 54],
    website: [412, 96, 61, 48],
    setup: [45, 31, 27, 22, 20],
    notes: [28, 25, 17, 11],
    key: [40, 14, 12, 7, 3],
  },
  retention: Array.from({ length: 8 }, (_, w) => ({
    week: new Date(Date.UTC(2026, 10, 4 + 7 * w)).toISOString().slice(0, 10),
    people: 4 + w,
    returned: Array.from({ length: 8 }, (_, i) => {
      const of = i + w < 8 ? 4 + w : 0;
      return { of, back: Math.round(of * (0.7 - i * 0.07)) };
    }),
  })),
  stuck: [
    { event: "setup step slow", detail: "step install", people: 11 },
    { event: "microphone blocked", detail: null, people: 6 },
    { event: "connection failed", detail: "no answer from extension", people: 3 },
    { event: "recording refused", detail: "not in a call", people: 2 },
  ],
  ...{ savedKeys: 3, ready: 54, failed: 4, notesSeconds: 74 },
  website: {
    visits: 412,
    installClicks: 57,
    sources: [
      { source: "linkedin", visits: 280 },
      { source: null, visits: 100 },
      { source: "google.com", visits: 32 },
    ],
  },
});

const replies = {
  "/v1/admin/overview": (route: Route) =>
    overview(Number(new URL(route.request().url()).searchParams.get("days"))),
};

test("the admin area has its own sign-in", async ({ page, context }) => {
  await fakeApi(context, { replies });
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin/login");
  await page.getByLabel("Email").fill("maya@example.com");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Only the approved admin account");
  await page.getByLabel("Password").fill("right-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByText("Visit to notes").locator("..")).toContainText("5.8%");
  await expect(page.getByText("93%", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("linkedin")).toBeVisible();
  await expect(page.getByText("People with a key saved now: 3")).toBeVisible();
  await expect(page.getByText("Over a minute installing the extension")).toBeVisible();
  // Only the step that loses the most people is marked.
  const setup = page.getByRole("list", { name: "Setting up" });
  await expect(setup.getByText(/ lost$/)).toHaveText("14 lost");
  await expect(page.getByRole("table", { name: "Who came back" }).getByRole("row")).toHaveCount(10);
  const each = page.getByRole("table", { name: "Activity each day" });
  await expect(each.getByRole("row")).toHaveCount(30);
  await page.getByRole("tab", { name: "7 days" }).click();
  await expect(each.getByRole("row")).toHaveCount(7);
  await page.getByRole("tab", { name: "Monthly" }).click();
  await expect(each.getByRole("row").first()).toContainText("19");
  await page.setViewportSize({ width: 375, height: 800 });
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/admin/login");
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin/login");
});

test("Google says when an account isn't approved", async ({ page, context }) => {
  await fakeApi(context);
  await page.goto("/admin/login?error=unable_to_create_session");
  await expect(page.getByRole("alert")).toContainText("Only the approved admin account");
});

test("numbers that fail to load can be tried again", async ({ page, context }) => {
  await fakeApi(context, { admin: true });
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("being signed in to Debrief opens nothing in the admin area", async ({ page, context }) => {
  await fakeApi(context, { signedIn: true, meetings: 1, replies });
  await page.goto("/meetings");
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL("/admin/login");
});
