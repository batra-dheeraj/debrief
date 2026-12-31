import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, test as base, chromium, expect, type Worker } from "@playwright/test";
import { config, fakeApi, ID, meeting } from "./fake-api";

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
  const stopped: string[] = [];
  await fakeApi(context, {
    signedIn: true,
    replies: {
      "POST /v1/public/events": (route) => {
        const { event, reason } = route.request().postDataJSON();
        if (event === "recording stopped") stopped.push(reason);
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
    },
  });
  await set(worker, { consent: true });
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
  await expect.poll(() => stopped).toEqual(["left the call", "left the call", "disconnected"]);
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

/** A real local server, because requests from the extension's background can't be faked in the page. */
async function backgroundApi(status: "recording" | "ready") {
  const calls: string[] = [];
  const server = createServer((req, res) => {
    calls.push(`${req.method} ${req.url} ${req.headers.authorization}`);
    res.setHeader("content-type", "application/json");
    if (req.method === "GET") res.end(JSON.stringify(meeting({ status })));
    else res.writeHead(204).end();
  });
  await new Promise<void>((done) => server.listen(0, done));
  const apiUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  return { calls, auth: { ...AUTH, apiUrl }, close: () => server.close() };
}

for (const status of ["recording", "ready"] as const) {
  test(`dismissing an upload deletes its audio (meeting is ${status})`, async ({ chrome: c }) => {
    const api = await backgroundApi(status);
    const popup = await c.context.newPage();
    await popup.goto(`chrome-extension://${c.id}/popup.html`);
    const chunks = (add: boolean) =>
      popup.evaluate(
        ([meetingId, add]) =>
          new Promise<number>((done) => {
            const req = indexedDB.open("dictai", 1);
            req.onupgradeneeded = () =>
              req.result
                .createObjectStore("chunks", { keyPath: ["meetingId", "seq"] })
                .createIndex("meetingId", "meetingId");
            req.onsuccess = () => {
              const store = req.result.transaction("chunks", "readwrite").objectStore("chunks");
              if (add) store.put({ meetingId, seq: 0, blob: new Blob(["audio"]) });
              const count = store.count();
              count.onsuccess = () => {
                req.result.close();
                done(count.result);
              };
            };
          }),
        [ID, add] as const,
      );
    expect(await chunks(true)).toBe(1);
    await set(c.worker, {
      auth: api.auth,
      consent: true,
      pendingUploads: [{ meetingId: ID, title: "M", error: "Upload failed", at: Date.now() }],
    });
    await popup.getByTitle("Dismiss").click();
    await expect(popup.getByText("Uploads that need attention")).toBeHidden();
    await expect.poll(() => chunks(false)).toBe(0);
    // A meeting whose upload did arrive must survive.
    const removal = `DELETE /v1/meetings/${ID} Bearer t`;
    if (status === "recording") await expect.poll(() => api.calls).toContain(removal);
    else {
      await expect.poll(() => api.calls).toContain(`GET /v1/meetings/${ID} Bearer t`);
      await popup.waitForTimeout(500);
      expect(api.calls).not.toContain(removal);
    }
    api.close();
  });
}

test("steps are counted only after agreeing, and sent once connected", async ({ chrome: c }) => {
  const sent: { event: string; secondsAgo: number }[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    if (req.url?.endsWith("/public/events")) sent.push(JSON.parse(body));
    res.writeHead(204).end();
  });
  await new Promise<void>((done) => server.listen(0, done));
  const apiUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  const page = await c.context.newPage();
  await page.goto(`chrome-extension://${c.id}/popup.html`);
  await expect(page.getByText("Review and agree")).toBeVisible();
  expect(await get(c.worker, "steps")).toBeUndefined();
  await page.goto(`chrome-extension://${c.id}/permissions.html`);
  await page.getByText("I agree").click();
  await expect.poll(() => get(c.worker, "steps")).toMatchObject([{ event: "extension agreed" }]);
  expect(sent).toEqual([]);

  await page.evaluate((a) => chrome.runtime.sendMessage({ type: "connect", ...a }), {
    ...AUTH,
    apiUrl,
  });
  await expect.poll(() => sent).toMatchObject([{ event: "extension agreed" }]);
  expect(await get(c.worker, "steps")).toEqual([]);
  await page.goto(`chrome-extension://${c.id}/popup.html`);
  await expect.poll(() => sent.map((e) => e.event)).toEqual(["extension agreed", "popup opened"]);
  server.close();
});

test("each part of connecting is counted, also when it fails", async ({ chrome: c }) => {
  const events: { event: string; name?: string; reason?: string }[] = [];
  let working = false;
  await fakeApi(c.context, {
    signedIn: true,
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": async (route) => {
        const { event, name, reason } = route.request().postDataJSON();
        events.push({ event, name, reason });
        await route.fulfill({ status: 204 });
      },
      "POST /v1/extension/token": async (route) => {
        if (working) return { token: "t", expiresAt: "2030-01-01T00:00:00.000Z" };
        await route.fulfill({ status: 500, json: { error: "Down" } });
      },
    },
  });
  const page = await c.context.newPage();
  await page.goto("/extension/connect");
  const connect = page.getByRole("button", { name: "Connect extension" });
  await connect.click();
  await expect(page.getByRole("alert")).toBeVisible();
  working = true;
  await connect.click();
  await expect(page.getByRole("link", { name: "Start a test call" })).toBeVisible();
  const steps = [
    { event: "extension found" },
    { event: "setup step seen", name: "step connect" },
    { event: "clicked", name: "connect extension" },
    { event: "connection failed", reason: "no answer from debrief" },
    { event: "clicked", name: "connect extension" },
    { event: "connection worked" },
    { event: "setup step seen", name: "step record" },
  ];
  await expect
    .poll(() =>
      events.filter((e) => !["page viewed", "setup opened", "key offer seen"].includes(e.event)),
    )
    .toEqual(steps);
});
