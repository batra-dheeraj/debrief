import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, test as base, chromium, expect, type Worker } from "@playwright/test";
import { fakeApi, ID } from "./fake-api";

const EXTENSION = join(import.meta.dirname, "../../extension/.output/chrome-mv3");
const CALL = "https://meet.google.com/abc-defg-hij";

const test = base.extend<{ chrome: { context: BrowserContext; worker: Worker; id: string } }>({
  chrome: async ({ baseURL }, use) => {
    const context = await chromium.launchPersistentContext(
      mkdtempSync(join(tmpdir(), "debrief-")),
      {
        channel: "chromium",
        baseURL,
        args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
      },
    );
    await context.route(/^https:\/\/(meet\.google|example)\.com\//, (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>Meet</title>" }),
    );
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use({ context, worker, id: new URL(worker.url()).host });
    await context.close();
  },
});
const AUTH = { token: "t", apiUrl: "http://localhost:4173", webUrl: "http://localhost:4173" };
const get = (w: Worker, key: string) =>
  w.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key) as Promise<
    { phase?: string; token?: string } | boolean | undefined
  >;
const set = (w: Worker, items: object) => w.evaluate((i) => chrome.storage.local.set(i), items);

test("records nothing before the user agrees", async ({ chrome: { context, worker, id } }) => {
  await fakeApi(context, { signedIn: true });
  await expect
    .poll(() => context.pages().some((p) => p.url().endsWith("/permissions.html")))
    .toBe(true);
  const call = await context.newPage();
  await call.goto(CALL);
  await set(worker, { auth: AUTH });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.getByText("Review and agree")).toBeVisible();
  const blocked = await popup.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: "https://meet.google.com/*" });
    return chrome.runtime.sendMessage({ type: "start-recording", tabId: tab?.id });
  });
  expect(blocked).toMatchObject({ ok: false, error: expect.stringMatching(/notice/) });

  const welcome = await context.newPage();
  await welcome.goto(`chrome-extension://${id}/permissions.html`);
  await welcome.getByText("I agree").click();
  await expect.poll(() => get(worker, "consent")).toBe(true);
  await popup.reload();
  await expect(popup.getByText("Record with Debrief")).toBeVisible();
});

test("stops when the call is left or the account disconnected, but not on reload", async ({
  chrome: c,
}) => {
  const { context, worker } = c;
  await fakeApi(context, { signedIn: true });
  const call = await context.newPage();
  await call.goto(CALL);
  const tabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ url: "https://meet.google.com/*" }))[0]?.id,
  );
  const phase = async () => ((await get(worker, "recording")) as { phase?: string } | null)?.phase;
  const recording = {
    meetingId: ID,
    tabId,
    meetCode: "abc-defg-hij",
    startedAt: Date.now() - 60_000,
    phase: "recording",
    micEnabled: true,
  };
  await set(worker, { auth: AUTH, recording });
  await call.reload();
  await call.waitForTimeout(500);
  expect(await phase()).toBe("recording");
  await call.goto("https://example.com/");
  await expect.poll(phase).not.toBe("recording");

  await call.goto(CALL);
  await set(worker, { recording });
  await call.goto("https://meet.google.com/zzz-zzzz-zzz");
  await expect.poll(phase).not.toBe("recording");

  await call.goto(CALL);
  await set(worker, { recording });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${c.id}/popup.html`);
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: "disconnect" }));
  await expect.poll(phase).not.toBe("recording");
  expect(await get(worker, "auth")).toBeFalsy();
});

test("stops on the screen Meet shows after leaving", async ({ chrome: { context, worker } }) => {
  const call = await context.newPage();
  await call.goto(CALL);
  const tabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ url: "https://meet.google.com/*" }))[0]?.id,
  );
  const phase = async () => ((await get(worker, "recording")) as { phase?: string } | null)?.phase;
  const show = (html: string) =>
    call.evaluate((h) => {
      document.body.innerHTML = h;
    }, html);
  await set(worker, {
    auth: AUTH,
    recording: {
      meetingId: ID,
      tabId,
      meetCode: "abc-defg-hij",
      startedAt: Date.now(),
      phase: "recording",
      micEnabled: true,
    },
  });
  // The same words inside a call, such as on a shared screen or in the chat, change nothing.
  await show("<div data-participant-id=1></div><h1>You left the meeting</h1>");
  await call.waitForTimeout(3000);
  expect(await phase()).toBe("recording");
  await show("<h1>You left the meeting</h1>");
  await expect.poll(phase).not.toBe("recording");
});

test("connects to the dashboard and follows setup to the first meeting", async ({ chrome: c }) => {
  const api = await fakeApi(c.context, { signedIn: true });
  const page = await c.context.newPage();
  await page.goto("/extension/connect");
  await page.getByRole("button", { name: "Connect extension" }).click();
  await expect(page.getByRole("link", { name: "Start a test call" })).toBeVisible();
  expect(await get(c.worker, "auth")).toMatchObject({ token: "extension-token" });
  api.meetings = 1;
  await expect(page.getByRole("link", { name: "See your meetings" })).toBeVisible({
    timeout: 10_000,
  });
});
