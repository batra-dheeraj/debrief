import type { Overview } from "@debrief/api-client";
import { expect, type Route, test } from "@playwright/test";
import { config, expectNoSidewaysScroll, fakeApi } from "./fake-api";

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

const person = (name: string, recorded: number, ready: number, ownKey = false) => ({
  ...{ id: name, name, email: `${name.split(" ")[0]?.toLowerCase()}@example.com` },
  ...{ joinedAt: "2026-12-28T09:00:00.000Z", recorded, ready, ownKey },
  lastRecordedAt: recorded ? "2026-12-30T09:00:00.000Z" : null,
  isAdmin: false,
});
const items = [
  person("Priya Nair", 0, 0),
  person("Leo Park", 4, 4, true),
  person("Sam Ortiz", 1, 0),
  person("Anika Rao", 0, 0),
];

test("everyone who signed up is listed, and their emails can be copied", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await fakeApi(context, {
    admin: true,
    replies: { ...replies, "/v1/admin/people": () => ({ items }) },
  });
  await page.goto("/admin");
  await page.getByRole("link", { name: "People" }).click();
  await expect(page).toHaveURL("/admin/people");
  const rows = page.getByRole("table", { name: "People" }).getByRole("row");
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(2)).toContainText("leo@example.com");
  await expect(rows.nth(2)).toContainText("Got notes");
  await page.getByRole("tab", { name: "Never recorded" }).click();
  await page.getByRole("button", { name: "Copy 2 emails" }).click();
  await expect(page.getByText("Copied 2 emails")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "priya@example.com, anika@example.com",
  );
  await page.getByLabel("Search people").fill("nobody");
  await expect(page.getByText("Nobody matches.")).toBeVisible();
  await page.getByLabel("Search people").fill("ANIKA");
  await expect(rows).toHaveCount(2);
  await page.setViewportSize({ width: 375, height: 800 });
  await expectNoSidewaysScroll(page);
});

test("the list of people is closed without the admin sign-in", async ({ page, context }) => {
  await fakeApi(context, { signedIn: true, replies: { "/v1/admin/people": () => ({ items }) } });
  await page.goto("/admin/people");
  await expect(page).toHaveURL("/admin/login");
});

test("picked accounts are deleted after asking, and the admin's own can't be", async ({
  page,
  context,
}) => {
  let people = [...items, { ...person("Maya Chen", 2, 2), isAdmin: true }];
  const deleted: string[] = [];
  const counted: unknown[] = [];
  const remove = (route: Route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split("/").at(-1) ?? "");
    deleted.push(id);
    people = people.filter((p) => p.id !== id);
    return route.fulfill({ status: 204 }).then(() => undefined);
  };
  await fakeApi(context, {
    admin: true,
    replies: {
      ...replies,
      "/v1/public/config": config({ analytics: true }),
      "/v1/admin/people": () => ({ items: people }),
      ...Object.fromEntries(
        people.map((p) => [`DELETE /v1/admin/people/${encodeURIComponent(p.id)}`, remove]),
      ),
      "POST /v1/public/events": (route) => {
        counted.push(route.request().postDataJSON());
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
    },
  });
  await page.goto("/admin/people");
  const rows = page.getByRole("table", { name: "People" }).getByRole("row");
  await expect(rows).toHaveCount(6);
  await expect(page.getByLabel("Pick maya@example.com")).toHaveCount(0);
  await page.getByLabel("Pick everyone shown").click();
  await page.getByLabel("Pick leo@example.com").click();
  // Hidden by the search, so not deleted even though it is picked.
  await page.getByLabel("Search people").fill("a");
  await page.getByLabel("Search people").fill("priya");
  await page.getByRole("button", { name: "Delete 1 account" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("priya@example.com");
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(deleted).toEqual([]);
  await page.getByLabel("Search people").fill("");
  await page.getByRole("button", { name: "Delete 3 accounts" }).click();
  await expect(page.getByRole("list", { name: "To be deleted" }).getByRole("listitem")).toHaveCount(
    3,
  );
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete 3 accounts" }).click();
  await expect(page.getByText("Deleted 3 accounts")).toBeVisible();
  await expect(rows).toHaveCount(3);
  expect(deleted.sort()).toEqual(["Anika Rao", "Priya Nair", "Sam Ortiz"]);

  // A browser that has opened the admin area is ours, so its visits aren't counted.
  await page.goto("/");
  await page.getByRole("link", { name: "Watch demo" }).click();
  await page.waitForTimeout(500);
  expect(counted).toEqual([]);
});
