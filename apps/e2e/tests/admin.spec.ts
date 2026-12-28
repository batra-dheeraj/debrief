import type { Overview } from "@debrief/api-client";
import { expect, test } from "@playwright/test";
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
  newAccounts: { total: 24, recorded: 13, gotNotes: 12, openedNotes: 9, recordedAgain: 6 },
  website: {
    visits: { now: 412, before: 0 },
    installClicks: 57,
    sources: [
      { source: "linkedin", visits: 280 },
      { source: null, visits: 100 },
      { source: "google.com", visits: 32 },
    ],
  },
});

test("admins see how the product is doing", async ({ page, context }) => {
  await fakeApi(context, {
    signedIn: true,
    admin: true,
    meetings: 1,
    replies: {
      "/v1/admin/overview": (route) =>
        overview(Number(new URL(route.request().url()).searchParams.get("days"))),
    },
  });
  await page.goto("/meetings");
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page.getByText("412")).toBeVisible();
  await expect(page.getByText("93%")).toBeVisible();
  await expect(page.getByText("linkedin")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(30);
  await page.getByRole("tab", { name: "7 days" }).click();
  await expect(page.getByRole("row")).toHaveCount(7);
  await page.setViewportSize({ width: 375, height: 800 });
  await expectNoSidewaysScroll(page);
});

test("numbers that fail to load can be tried again", async ({ page, context }) => {
  await fakeApi(context, { signedIn: true, admin: true });
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("nobody else finds the admin page", async ({ page, context }) => {
  await fakeApi(context, { signedIn: true, meetings: 1 });
  await page.goto("/admin");
  await expect(page.getByText("We can’t find that page")).toBeVisible();
  await page.goto("/meetings");
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
});
