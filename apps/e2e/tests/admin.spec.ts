import type { Overview } from "@debrief/api-client";
import { expect, type Route, test } from "@playwright/test";
import { expectNoSidewaysScroll, fakeApi } from "./fake-api";

const overview = (days: number): Overview => ({
  accounts: { now: 24, before: 11 },
  active: { now: 13, before: 6 },
  meetings: { now: 58, before: 21 },
  ...{ ready: 54, failed: 4, notesSeconds: 74 },
  daily: Array.from({ length: days }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 29 - days + 1 + i)).toISOString().slice(0, 10),
    meetings: (i * 7) % 5,
  })),
  newAccounts: {
    total: 24,
    hasExtension: 19,
    connected: 16,
    recorded: 13,
    gotNotes: 12,
    openedNotes: 9,
    recordedAgain: 6,
  },
  savedKeys: 3,
  website: {
    keySteps: { offerSeen: 21, offerClicked: 9, assemblyaiOpened: 5, saved: 2 },
    visits: { now: 412, before: 0 },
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
  await expect(page.getByText("412")).toBeVisible();
  await expect(page.getByText("93%")).toBeVisible();
  await expect(page.getByText("linkedin")).toBeVisible();
  await expect(page.getByText("People with a key saved now: 3")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(30);
  await page.getByRole("tab", { name: "7 days" }).click();
  await expect(page.getByRole("row")).toHaveCount(7);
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
