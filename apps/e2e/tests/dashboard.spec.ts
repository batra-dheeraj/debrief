import type { Meeting } from "@debrief/api-client";
import { type BrowserContext, expect, type Page, type Route, test } from "@playwright/test";
import {
  config,
  expectNoSidewaysScroll,
  fakeApi,
  ID,
  meeting,
  notes,
  task,
  transcript,
} from "./fake-api";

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

test("a wrong address leads back home", async ({ page, context }) => {
  await fakeApi(context);
  await page.goto("/nope");
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page).toHaveURL("/");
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

test("the player knows how long a recording is", async ({ page, context }) => {
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: meeting(),
      [`${PAGE}/transcript`]: transcript({ A: "Speaker A" }),
      [`${PAGE}/notes`]: notes(),
      [`${PAGE}/recording/url`]: {
        url: "http://localhost:4173/recording.webm",
        mimeType: "audio/webm",
        expiresAt: "2030-01-01T00:00:00.000Z",
      },
    },
  });
  // Chrome's recorder leaves the length out of the file, just like in the extension.
  await page.goto("/login");
  const audio = await page.evaluate(async () => {
    const ctx = new AudioContext();
    const out = ctx.createMediaStreamDestination();
    const tone = ctx.createOscillator();
    tone.connect(out);
    tone.start();
    const recorder = new MediaRecorder(out.stream, {
      mimeType: "audio/webm;codecs=opus",
      audioBitsPerSecond: 256_000,
    });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.start(500);
    await new Promise((r) => setTimeout(r, 2000));
    await new Promise((r) => {
      recorder.onstop = r;
      recorder.stop();
    });
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  // Answers in parts like real storage. Given the whole file at once, Chrome finds the end itself.
  await context.route("**/recording.webm", (route) => {
    const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? "")?.[1] ?? 0);
    return route.fulfill({
      status: 206,
      contentType: "audio/webm",
      headers: {
        "accept-ranges": "bytes",
        "content-range": `bytes ${from}-${audio.length - 1}/${audio.length}`,
      },
      body: Buffer.from(audio).subarray(from),
    });
  });
  await page.goto(`/meetings/${ID}`);
  const player = page.locator("audio");
  const read = (key: "duration" | "currentTime") =>
    player.evaluate((a: HTMLAudioElement, k) => a[k], key);
  await expect.poll(async () => Number.isFinite(await read("duration"))).toBe(true);
  expect(await read("duration")).toBeGreaterThan(1);
  await expect.poll(() => read("currentTime")).toBe(0);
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

test("someone out of minutes can add their own AssemblyAI key", async ({ page, context }) => {
  let ownKeyEnd: string | null = null;
  await fakeApi(context, {
    signedIn: true,
    replies: {
      [PAGE]: meeting({
        status: "failed",
        error: "To keep going, add your own AssemblyAI key in Settings.",
      }),
      "/v1/stats": () => ({
        totalMeetings: 1,
        totalDurationMs: 0,
        meetingsThisWeek: 1,
        openActionItems: 0,
        processing: 0,
        usedMs: 3_600_000,
        limitMs: 3_600_000,
        ownKeyEnd,
      }),
      "PUT /v1/me/assemblyai-key": (route) => {
        const { key } = route.request().postDataJSON() as { key: string };
        if (key === "wrong") {
          return route
            .fulfill({ status: 400, json: { error: "AssemblyAI didn't accept this key." } })
            .then(() => undefined);
        }
        ownKeyEnd = key.slice(-4);
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
      "DELETE /v1/me/assemblyai-key": (route) => {
        ownKeyEnd = null;
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
    },
  });
  await page.goto("/meetings");
  await expect(page.getByRole("link", { name: /out of recording time/ })).toBeVisible();
  await page.goto(`/meetings/${ID}`);
  await page.getByRole("link", { name: "Open key settings" }).click();
  await expect(page).toHaveURL("/settings#assemblyai-key");
  await expect(page.getByRole("link", { name: "Open the AssemblyAI dashboard" })).toBeVisible();

  const input = page.getByLabel("API key");
  await input.fill("wrong");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByRole("alert")).toContainText("didn't accept this key");
  await input.fill("abcdef123456");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText("Saved key ending in 3456")).toBeVisible();
  await page.getByRole("button", { name: "Remove key" }).click();
  await expect(input).toBeVisible();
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

test("an ordinary API error isn't reported as a crash", async ({ page, context }) => {
  await fakeApi(context, {
    signedIn: true,
    replies: { "/v1/public/config": config({ sentryDsn: "https://key@sentry.test/1" }) },
  });
  const reports: string[] = [];
  await context.route("https://sentry.test/**", (route) => {
    reports.push(route.request().postData() ?? "");
    return route.fulfill({ json: {} });
  });
  const loaded = page.waitForResponse(/error-reports/);
  await page.goto(`/meetings/${ID}`);
  await loaded;
  await expect(page.getByText("Not found")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(reports).toEqual([]);
});

test("visits are counted without cookies or meeting details", async ({ page, context }) => {
  const events: Record<string, unknown>[] = [];
  await fakeApi(context, {
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": (route) => {
        events.push(route.request().postDataJSON());
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
      [PAGE]: meeting(),
      [`${PAGE}/transcript`]: transcript({}),
      [`${PAGE}/notes`]: notes(),
    },
  });
  await page.goto("/?utm_source=linkedin");
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.locator("#name").fill("Maya Chen");
  await page.locator("#email").fill("maya@example.com");
  await page.locator("#password").fill("password1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Welcome, Maya")).toBeVisible();
  await expect
    .poll(() =>
      events
        .filter((e) => !/^clicked|section seen|setup step|extension/.test(String(e.event)))
        .map((e) => [e.event, e.page, e.source]),
    )
    .toEqual([
      ["page viewed", "/", "linkedin"],
      ["page viewed", "/login", undefined],
      ["page viewed", "/signup", undefined],
      ["sign-up started", undefined, undefined],
      ["signed in", undefined, undefined],
      ["page viewed", "/meetings", undefined],
      ["setup opened", undefined, undefined],
      ["key offer seen", undefined, undefined],
    ]);
  expect(new Set(events.map((e) => e.visitorId)).size).toBe(1);

  await page.goto(`/meetings/${ID}`);
  await expect.poll(() => events.at(-1)?.event).toBe("notes opened");
  expect(JSON.stringify(events)).not.toMatch(/Maya|maya@|1111-|Website launch/);
  expect(await context.cookies()).toEqual([]);
});

test("nothing is counted for visitors who ask not to be tracked", async ({ page, context }) => {
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
  );
  let counted = 0;
  await fakeApi(context, {
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": () => {
        counted++;
        return {};
      },
    },
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByText("Welcome back")).toBeVisible();
  await page.waitForTimeout(500);
  expect(counted).toBe(0);
});

test("logging out leads to the sign-in page, but only once it worked", async ({
  page,
  context,
}) => {
  let answer: "offline" | "error" | "ok" = "offline";
  const api = await fakeApi(context, {
    signedIn: true,
    replies: {
      "POST /api/auth/sign-out": (route) => {
        if (answer === "offline") return route.abort().then(() => undefined);
        if (answer === "error") {
          return route.fulfill({ status: 500, json: {} }).then(() => undefined);
        }
        api.signedIn = false;
        return { success: true };
      },
    },
  });
  await page.goto("/settings");
  const logOut = async () => {
    await page.getByRole("button", { name: /Maya Chen/ }).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
  };
  for (const failure of ["offline", "error"] as const) {
    answer = failure;
    await logOut();
    await expect(page.getByText("You’re still signed in").first()).toBeVisible();
    await expect(page).toHaveURL("/settings");
    await page.reload();
  }
  answer = "ok";
  await logOut();
  await expect(page).toHaveURL("/login");
  await expect(page.locator("#email")).toBeVisible();
});

test("a list that fails to load doesn't look empty", async ({ page, context }) => {
  let down = true;
  await fakeApi(context, {
    signedIn: true,
    meetings: 1,
    replies: {
      "/v1/meetings": (route) =>
        down
          ? route.fulfill({ status: 502, json: { error: "Bad gateway" } }).then(() => undefined)
          : { items: [meeting()], nextCursor: null },
    },
  });
  await page.goto("/meetings");
  const again = page.getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("No meetings yet")).toBeHidden();
  down = false;
  await again.click();
  await expect(page.getByRole("link", { name: "Website launch planning" })).toBeVisible();
});

test("a to-do from any meeting can be ticked off on the dashboard", async ({ page, context }) => {
  let fail = true;
  await fakeApi(context, {
    signedIn: true,
    meetings: 1,
    replies: {
      "/v1/meetings": { items: [meeting()], nextCursor: null },
      "/v1/action-items": {
        items: [{ ...task("Send the email", "Leo"), meetingId: ID, meetingTitle: "Launch" }],
      },
      [`PATCH ${PAGE}/action-items/Send%20the%20email`]: (route) =>
        fail
          ? route.fulfill({ status: 500, json: { error: "Not saved" } }).then(() => undefined)
          : { ...task("Send the email", "Leo"), done: true },
    },
  });
  await page.goto("/meetings");
  const box = page.getByRole("checkbox", { name: "Send the email" });
  await box.click();
  await expect(page.getByText("Not saved")).toBeVisible();
  await expect(box).not.toBeChecked();
  fail = false;
  await box.click();
  await expect(box).toBeChecked();
});

test("the theme can be changed from the side panel", async ({ page, context }) => {
  await fakeApi(context, { signedIn: true, meetings: 1 });
  await page.goto("/meetings");
  await page.getByRole("button", { name: /^Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: /^Theme/ }).click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("an account is deleted only after typing its email", async ({ page, context }) => {
  let down = true;
  let asked = 0;
  const api = await fakeApi(context, {
    signedIn: true,
    replies: {
      "DELETE /v1/me": (route) => {
        asked++;
        if (down) {
          return route
            .fulfill({ status: 500, json: { error: "Server error" } })
            .then(() => undefined);
        }
        api.signedIn = false;
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
      "POST /api/auth/sign-out": { success: true },
    },
  });
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  const confirm = dialog.getByRole("button", { name: "Delete account" });
  const email = dialog.getByLabel("Type maya@example.com to confirm");
  await expect(confirm).toBeDisabled();
  await email.fill("someone@example.com");
  await email.press("Enter");
  await expect(confirm).toBeDisabled();
  expect(asked).toBe(0);
  await email.fill("Maya@example.com");
  await confirm.click();
  await expect(dialog.getByText("Server error")).toBeVisible();
  down = false;
  await confirm.click();
  await expect(page.getByText("Your account is deleted")).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.goto("/meetings");
  await expect(page).toHaveURL(/\/login\?/);
});

test.describe("things that need attention", () => {
  const cut = { id: "24cdd9d8-50d2-4814-a01c-6e0e694fc2a6", title: "Weekly planning" };
  const CUT = `/v1/meetings/${cut.id}`;

  /** Someone out of time, whose cut notes are ready again. */
  async function open(context: BrowserContext, page: Page) {
    const state = { status: "ready" as Meeting["status"], ownKeyEnd: null as string | null };
    const current = () => meeting({ ...cut, status: state.status });
    await fakeApi(context, {
      signedIn: true,
      replies: {
        "/v1/meetings": () => ({ items: [current()], nextCursor: null }),
        [CUT]: current,
        [`${CUT}/transcript`]: transcript({ A: "Speaker A" }),
        [`${CUT}/notes`]: notes({ actionItems: [task("Send the plan")] }),
        "/v1/stats": () => ({
          ...{ totalMeetings: 1, totalDurationMs: 0, meetingsThisWeek: 1, openActionItems: 0 },
          ...{ processing: 0, usedMs: 4_320_000, limitMs: 3_600_000 },
          ownKeyEnd: state.ownKeyEnd,
        }),
        "PUT /v1/me/assemblyai-key": (route) => {
          state.ownKeyEnd = "3456";
          return route.fulfill({ status: 204 }).then(() => undefined);
        },
      },
    });
    await page.goto("/meetings");
    const panel = page.getByRole("region", { name: "Needs your attention" });
    return { state, panel, rows: panel.getByRole("listitem") };
  }

  test("each leaves once it is dealt with", async ({ page, context }) => {
    const { panel, rows } = await open(context, page);
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Sorry, we missed the end of “Weekly planning”");

    await panel.getByRole("link", { name: /Your full notes/ }).click();
    await expect(page).toHaveURL(`/meetings/${cut.id}`);
    await expect(page.getByText("Send the plan")).toBeVisible();
    await page.getByRole("link", { name: "Meetings" }).first().click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("out of recording time");

    await panel.getByRole("link", { name: /out of recording time/ }).click();
    await expect(page).toHaveURL("/settings#assemblyai-key");
    await expect(page.getByLabel("API key")).toBeInViewport();
    await page.getByLabel("API key").fill("abcdef123456");
    await page.getByRole("button", { name: "Save key" }).click();
    await expect(page.getByText("Saved key ending in 3456")).toBeVisible();
    await page.getByRole("link", { name: "Meetings" }).first().click();
    await expect(page.getByPlaceholder("Search titles")).toBeVisible();
    await expect(panel).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Weekly planning")).toBeVisible();
    await expect(panel).toHaveCount(0);
  });

  test("notes opened from the list count too, but not before they are ready", async ({
    page,
    context,
  }) => {
    const { state, panel, rows } = await open(context, page);
    state.status = "transcribing";
    await page.reload();
    await expect(rows.first()).toContainText("We’re writing your full notes");
    await expect(panel.getByRole("link", { name: /Your full notes/ })).toHaveCount(0);
    await page.goto(`/meetings/${cut.id}`);
    await page.goto("/meetings");
    await expect(rows).toHaveCount(2);

    state.status = "ready";
    await page.reload();
    await page.getByRole("link", { name: /^Weekly planning/ }).click();
    await expect(page.getByText("Send the plan")).toBeVisible();
    await page.goto("/meetings");
    await expect(rows).toHaveCount(1);
  });

  test("the rows work from the keyboard and fit a phone", async ({ page, context }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const { panel } = await open(context, page);
    const read = panel.getByRole("link", { name: /Your full notes/ });
    await expect(read).toBeInViewport({ ratio: 1 });
    await expectNoSidewaysScroll(page);
    await read.focus();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("link", { name: /out of recording time/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/settings#assemblyai-key");
    await page.goBack();
    await read.press("Enter");
    await expect(page).toHaveURL(`/meetings/${cut.id}`);
  });
});

test("a key is offered from the first day until one is saved", async ({ page, context }) => {
  const stats = {
    ...{ totalMeetings: 0, totalDurationMs: 0, meetingsThisWeek: 0, openActionItems: 0 },
    ...{ processing: 0, usedMs: 0, limitMs: 3_600_000, ownKeyEnd: null as string | null },
  };
  await fakeApi(context, {
    signedIn: true,
    replies: {
      "/v1/stats": () => stats,
      "/v1/meetings": { items: [meeting()], nextCursor: null },
      "PUT /v1/me/assemblyai-key": (route) => {
        stats.ownKeyEnd = "3456";
        return route.fulfill({ status: 204 }).then(() => undefined);
      },
    },
  });
  const offer = page.getByRole("link", { name: /Add your own AssemblyAI key/ });
  await page.goto("/meetings");
  await expect(page.getByText("Welcome, Maya")).toBeVisible();
  await expect(offer).toContainText("free to start");

  stats.totalMeetings = 1;
  await page.reload();
  await expect(page.getByText(meeting().title)).toBeVisible();
  await offer.click();
  await expect(page).toHaveURL("/settings#assemblyai-key");
  await page.getByLabel("API key").fill("abcdef123456");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText("Saved key ending in 3456")).toBeVisible();

  for (const totalMeetings of [1, 0]) {
    stats.totalMeetings = totalMeetings;
    await page.goto("/meetings");
    await expect(page.getByText(totalMeetings ? meeting().title : "Welcome, Maya")).toBeVisible();
    await expect(offer).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Needs your attention" })).toHaveCount(0);
  }
});

/** Answers the event route, and keeps what was sent without the random id. */
function countEvents() {
  const events: Record<string, unknown>[] = [];
  const reply = async (route: Route) => {
    const { visitorId, device, ...event } = route.request().postDataJSON();
    events.push(event);
    await route.fulfill({ status: 204 });
  };
  return { events, reply };
}

test("each step to adding a key is counted once", async ({ page, context }) => {
  const { events, reply } = countEvents();
  await context.route("https://www.assemblyai.com/**", (route) => route.fulfill({ body: "" }));
  await fakeApi(context, {
    signedIn: true,
    meetings: 1,
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": reply,
    },
  });
  const seen = (event: string) => expect.poll(() => events.map((e) => e.event)).toContain(event);
  await page.goto("/meetings");
  await seen("key offer seen");
  await page.getByRole("link", { name: /Add your own AssemblyAI key/ }).click();
  await page.getByRole("link", { name: "Open the AssemblyAI dashboard" }).click();
  await seen("AssemblyAI opened");
  expect(events.filter((e) => e.event !== "page viewed")).toEqual([
    { event: "key offer seen", place: "dashboard" },
    { event: "key offer clicked", place: "dashboard" },
    { event: "key steps seen" },
    { event: "AssemblyAI opened" },
  ]);
});

test("clicks and sections are counted by fixed names", async ({ page, context }) => {
  const { events, reply } = countEvents();
  await fakeApi(context, {
    signedIn: true,
    meetings: 1,
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": reply,
      "/v1/meetings": { items: [meeting()], nextCursor: null },
      [PAGE]: meeting(),
      [`${PAGE}/transcript`]: transcript({ A: "Maya" }),
      [`${PAGE}/notes`]: notes(),
    },
  });
  await page.goto("/");
  await page.locator("#questions").scrollIntoViewIfNeeded();
  await page.getByText("What does it cost?").click();
  await page.goto("/meetings");
  await page.getByLabel("Search meetings").fill("secret merger");
  await page.getByRole("link", { name: /Website launch/ }).click();
  await page.getByRole("tab", { name: "Transcript" }).click();
  await page.getByRole("button", { name: "Meeting actions" }).click();
  await page.getByRole("menuitem", { name: "Delete meeting" }).click();
  await expect
    .poll(() => events)
    .toEqual(
      expect.arrayContaining([
        { event: "section seen", name: "questions" },
        { event: "clicked", name: "question" },
        { event: "page viewed", page: "/meetings" },
        { event: "searched" },
        { event: "clicked", name: "open meeting" },
        { event: "page viewed", page: "/meetings/one" },
        { event: "clicked", name: "transcript tab" },
        { event: "clicked", name: "meeting menu" },
        { event: "clicked", name: "delete meeting" },
      ]),
    );
  expect(JSON.stringify(events)).not.toMatch(/secret|merger|Maya|1111-|Website launch/);
});

test("setup says which step someone is stuck on", async ({ page, context }) => {
  const { events, reply } = countEvents();
  await page.clock.install();
  await fakeApi(context, {
    signedIn: true,
    replies: {
      "/v1/public/config": config({ analytics: true }),
      "POST /v1/public/events": reply,
    },
  });
  await page.goto("/extension/connect");
  await expect(page.getByText("Looking for the extension")).toBeVisible();
  await page.clock.runFor(2000);
  const setup = () => events.filter((e) => /setup step|extension/.test(String(e.event)));
  await expect
    .poll(setup)
    .toEqual([
      { event: "extension not found" },
      { event: "setup step seen", name: "step install" },
    ]);
  await page.clock.runFor(61_000);
  await expect.poll(setup).toContainEqual({ event: "setup step slow", name: "step install" });
});
