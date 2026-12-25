import { expect, test } from "@playwright/test";
import { config, fakeApi, ID, meeting, notes, task, transcript } from "./fake-api";

const PAGE = `/v1/meetings/${ID}`;

test("new users go from sign-up to setup", async ({ page, context }) => {
  await fakeApi(context);
  await page.goto("/extension/connect");
  await expect(page).toHaveURL(/\/signup\?.*connect/);
  await page.goto("/signup");
  await page.locator("#name").fill("Maya Chen");
  await page.locator("#email").fill("maya@example.com");
  await page.locator("#password").fill("password1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Welcome, Maya")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add to Chrome" })).toBeVisible();
});

test("the dashboard needs a sign-in", async ({ page, context }) => {
  await fakeApi(context);
  await page.goto("/meetings");
  await expect(page).toHaveURL(/\/login\?/);
});

test("notes that fail to load can be tried again", async ({ page, context }) => {
  let down = true;
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: meeting(),
      [`${PAGE}/transcript`]: transcript({}),
      [`${PAGE}/notes`]: (route) =>
        down
          ? route.fulfill({ status: 502, json: { error: "Bad gateway" } }).then(() => undefined)
          : notes({ actionItems: [task("Finish the checks")] }),
    },
  });
  await page.goto(`/meetings/${ID}`);
  const again = page.getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible();
  down = false;
  await again.click();
  await expect(page.getByText("Finish the checks")).toBeVisible();
});

test("meetings open from the keyboard", async ({ page, context }) => {
  await fakeApi(context, {
    signedIn: true,
    meetings: 1,
    replies: { "/v1/meetings": { items: [meeting()], nextCursor: null }, [PAGE]: meeting() },
  });
  await page.goto("/meetings");
  await page.getByPlaceholder("Search titles").focus();
  const link = page.getByRole("link", { name: "Website launch planning" });
  await expect(link).toBeVisible();
  for (let i = 0; i < 3; i++) {
    if (await link.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/meetings/${ID}`);
  await page.goBack();
  await expect(page).toHaveURL("/meetings");
});

test("rewritten notes replace the old ones", async ({ page, context }) => {
  let rewritten = false;
  let status: "ready" | "structuring" = "ready";
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: () => meeting({ status }),
      [`${PAGE}/transcript`]: transcript({}),
      [`${PAGE}/notes`]: () => notes(rewritten ? { actionItems: [task("A new to-do")] } : {}),
      [`POST ${PAGE}/notes/regenerate`]: () => {
        status = "structuring";
        setTimeout(() => {
          status = "ready";
          rewritten = true;
        }, 1000);
        return {};
      },
    },
  });
  await page.goto(`/meetings/${ID}`);
  await expect(page.getByText("No decisions or to-dos found")).toBeVisible();
  await page.getByRole("button", { name: "Write the notes again" }).click();
  await expect(page.getByText("A new to-do")).toBeVisible({ timeout: 10_000 });
});

test("a voice is named in one tap, and the name can be changed", async ({ page, context }) => {
  const names: Record<string, string> = { A: "Speaker A", B: "Speaker B" };
  const rename = (label: string) => (route: { request(): { postDataJSON(): unknown } }) => {
    names[label] = (route.request().postDataJSON() as { displayName: string }).displayName;
    return { label, displayName: names[label] };
  };
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: meeting({ participants: [{ name: "Priya Shah" }, { name: "mic_off" }] }),
      [`${PAGE}/transcript`]: () => transcript(names),
      [`${PAGE}/notes`]: () => notes({ actionItems: [task("Finish the checks", names.A)] }),
      [`PATCH ${PAGE}/speakers/A`]: rename("A"),
      [`PATCH ${PAGE}/speakers/B`]: rename("B"),
    },
  });
  await page.goto(`/meetings/${ID}`);
  await page.getByRole("button", { name: "Speaker A" }).click();
  await expect(page.getByRole("menu")).toContainText("“Line from A”");
  await expect(page.getByRole("menuitem")).toHaveText(["Priya Shah", "Maya Chen", "Someone else…"]);
  await page.getByRole("menuitem", { name: "Priya Shah" }).click();
  await expect(page.locator("label").getByText("Priya Shah")).toBeVisible();

  await page.getByRole("button", { name: "Speaker B" }).click();
  await page.getByRole("menuitem", { name: "Someone else…" }).click();
  await page.getByRole("textbox", { name: "Name for Speaker B" }).fill("Rahul");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Who’s who?")).toBeHidden();
  await page.getByRole("button", { name: "Rahul" }).click();
  await page.getByRole("menuitem", { name: "Someone else…" }).click();
  await expect(page.getByRole("textbox", { name: "Name for Rahul" })).toHaveValue("Rahul");
});

test("a failed change says so", async ({ page, context }) => {
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: meeting(),
      [`${PAGE}/transcript`]: transcript({ A: "Speaker A" }),
      [`${PAGE}/notes`]: notes(),
      [`PATCH ${PAGE}/speakers/A`]: (route) =>
        route.fulfill({ status: 500, json: { error: "Not saved" } }).then(() => undefined),
    },
  });
  await page.goto(`/meetings/${ID}`);
  await page.getByRole("button", { name: "Speaker A" }).click();
  await page.getByRole("menuitem", { name: "Maya Chen" }).click();
  await expect(page.getByText("Not saved")).toBeVisible();
});

test("a broken page alerts us without quoting it", async ({ page, context }) => {
  await fakeApi(context, {
    replies: { "/v1/public/config": config({ sentryDsn: "https://key@sentry.test/1" }) },
  });
  const reports: string[] = [];
  await context.route("https://sentry.test/**", (route) => {
    reports.push(route.request().postData() ?? "");
    return route.fulfill({ json: {} });
  });
  await context.route("**/broken.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "throw new TypeError('Cannot read \"Priya resigns\"')",
    }),
  );
  const loaded = page.waitForResponse(/error-reports/);
  await page.goto("/login");
  await loaded;
  await page.waitForLoadState("networkidle");
  await page.addScriptTag({ url: "/broken.js" }).catch(() => {});
  await expect.poll(() => reports.join()).toContain("Cannot read");
  expect(reports.join()).not.toMatch(/Priya|breadcrumbs|ip_address/);
});
