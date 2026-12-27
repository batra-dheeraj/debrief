import { devices, expect, test } from "@playwright/test";
import { config, expectNoSidewaysScroll, fakeApi, STORE } from "./fake-api";

test.describe("on a computer", () => {
  test("sends visitors to the store and shows the steps", async ({ page, context }) => {
    await fakeApi(context);
    await page.goto("/");
    await page.getByText("What does it cost?").click();
    await expect(page.getByText("Debrief is free.")).toBeVisible();
    const add = page.getByRole("link", { name: "Add to Chrome" });
    await expect(add).toHaveCount(3);
    for (const link of await add.all()) await expect(link).toHaveAttribute("href", STORE);

    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", { name: "Next step" }).click();
      await expect(page.getByRole("button", { name: `Step ${i + 2}:` })).toHaveAttribute(
        "aria-current",
        "step",
      );
    }
    await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();
    await expectNoSidewaysScroll(page);
  });

  test("opens in browsers from before Array.at", async ({ page, context }) => {
    await context.addInitScript("delete Array.prototype.at");
    await fakeApi(context);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Add to Chrome" }).first()).toBeVisible();
    await expect(page.getByText("This page didn’t load")).toBeHidden();
  });

  test("can be reloaded when part of it didn't download", async ({ page, context }) => {
    await fakeApi(context);
    let offline = true;
    await context.route("**/assets/routes-*.js", (route) =>
      offline ? route.abort() : route.continue(),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "This page didn’t load" })).toBeVisible();
    offline = false;
    await page.getByRole("button", { name: "Reload" }).click();
    await expect(page.getByRole("link", { name: "Add to Chrome" }).first()).toBeVisible();
  });

  test("offers the download until there is a store listing", async ({ page, context }) => {
    await fakeApi(context, {
      replies: { "/v1/public/config": config({ chromeStoreUrl: null }) },
    });
    await page.goto("/");
    await page.getByRole("link", { name: "Add to Chrome" }).first().click();
    await expect(page.getByRole("link", { name: "Download Debrief" })).toHaveAttribute(
      "href",
      "/downloads/debrief-extension.zip",
    );
  });

  test("plays the demo without losing the visitor's place", async ({ page, context }) => {
    await fakeApi(context);
    await page.goto("/");
    const watch = page.getByRole("link", { name: "Watch demo" });
    await watch.waitFor();
    await page.evaluate(() => scrollTo({ top: 120, behavior: "instant" }));
    await watch.click();
    const video = page.locator("video");
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "1.5 times speed" }).click();
    expect(await video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1.5);
    await page.getByRole("button", { name: "Close the demo" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(120);
  });

  test("turns the example meeting into notes", async ({ page, context }) => {
    await fakeApi(context);
    await page.goto("/");
    await page
      .getByText("Open questions")
      .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.locator("#task-checks").click();
    await page.locator("#task-email").click();
    await expect(page.getByText("nobody had to chase")).toBeVisible();
    await page.getByPlaceholder("Search your meetings").fill("sign-up");
    await expect(page.getByText("Weekly design review")).toBeVisible();
    await expect(page.getByText("Three weeks ago")).toHaveCount(0);
  });

  test("shows finished notes at once with reduced motion", async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fakeApi(context);
    await page.goto("/");
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  });
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _, ...iPhone } = devices["iPhone 14"];
  test.use(iPhone);

  test("hands over to the computer, before and after signing up", async ({ page, context }) => {
    const api = await fakeApi(context);
    await page.addInitScript(() => {
      navigator.share = async (data) => {
        document.title = `shared ${data?.url}`;
      };
    });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Add to Chrome" })).toHaveCount(0);
    await page.getByRole("link", { name: "Set up on my computer" }).click();
    await page.getByRole("button", { name: "Send me the link" }).click();
    await expect(page.getByText("Link sent. Next:")).toBeVisible();
    await expectNoSidewaysScroll(page);

    api.signedIn = true;
    await page.goto("/meetings");
    await expect(page.getByText("Finish on your computer")).toBeVisible();
    await expect(page.getByText("Looking for the extension")).toHaveCount(0);
    await page.getByRole("button", { name: "Send me the link" }).click();
    await expect(page).toHaveTitle(/shared .*\/extension\/connect$/);
    await expectNoSidewaysScroll(page);
  });
});

test("help opens without an account, from the home page", async ({ page, context }) => {
  await fakeApi(context);
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Help" }).click();
  await expect(page).toHaveURL("/help");
  await expect(page.getByRole("heading", { name: "Record your first meeting" })).toBeVisible();
  await page.getByRole("link", { name: "When something goes wrong" }).click();
  await expect(page.getByText("The upload failed.")).toBeInViewport();
  await expectNoSidewaysScroll(page);
});
