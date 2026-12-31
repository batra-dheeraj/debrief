import type {
  Meeting,
  MeetingNotes,
  NotesResponse,
  PublicConfig,
  Transcript,
} from "@debrief/api-client";
import { type BrowserContext, expect, type Page, type Route } from "@playwright/test";

export const STORE = "https://chromewebstore.google.com/detail/debrief";
export const ID = "11111111-1111-4111-8111-111111111111";
const NOW = "2026-12-23T09:30:00.000Z";

export const config = (over: Partial<PublicConfig> = {}): PublicConfig => ({
  authProviders: { email: true, google: true },
  chromeStoreUrl: STORE,
  extensionDownload: true,
  minutesPerUser: 60,
  sentryDsn: null,
  analytics: false,
  release: null,
  ...over,
});
export const meeting = (over: Partial<Meeting> = {}): Meeting => ({
  id: ID,
  title: "Website launch planning",
  meetCode: "abc-defg-hij",
  status: "ready",
  error: null,
  participants: [],
  startedAt: NOW,
  endedAt: NOW,
  durationMs: 1_440_000,
  speakerCount: 2,
  openActionItems: 1,
  tldr: "Launch is set for Monday.",
  createdAt: NOW,
  ...over,
});
export const notes = (over: Partial<MeetingNotes> = {}): NotesResponse => ({
  model: "test",
  updatedAt: NOW,
  notes: {
    title: "Website launch planning",
    tldr: "Launch is set for Monday.",
    summary: "The team agreed.",
    topics: [],
    keyPoints: [],
    decisions: [],
    actionItems: [],
    openQuestions: [],
    ...over,
  },
});
export const task = (text: string, owner: string | null = null) => ({
  id: text,
  text,
  owner,
  due: null,
  done: false,
});
export const transcript = (names: Record<string, string>): Transcript => ({
  language: "en",
  confidence: 1,
  speechModel: null,
  speakers: Object.entries(names).map(([label, displayName]) => ({ label, displayName })),
  utterances: Object.keys(names).map((speakerLabel, i) => ({
    id: `22222222-2222-4222-8222-22222222222${i}`,
    speakerLabel,
    text: `Line from ${speakerLabel}`,
    startMs: i * 1000,
    endMs: i * 1000 + 900,
  })),
});

type Reply = object | ((route: Route) => object | Promise<unknown>);

/** Answers the API from `replies`, keyed like "PATCH /v1/meetings/x" ("GET" may be left out). */
export async function fakeApi(
  context: BrowserContext,
  opts: {
    signedIn?: boolean;
    admin?: boolean;
    meetings?: number;
    replies?: Record<string, Reply>;
  } = {},
) {
  const state = {
    signedIn: false,
    admin: false,
    meetings: 0,
    replies: {} as Record<string, Reply>,
    ...opts,
  };
  const json = (route: Route, body: object, status = 200) => route.fulfill({ status, json: body });
  await context.route(/\/(v1|api)\//, async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    const reply =
      state.replies[`${method} ${pathname}`] ?? (method === "GET" && state.replies[pathname]);
    if (typeof reply === "function") {
      const body = await reply(route);
      return body ? json(route, body) : undefined;
    }
    if (reply) return json(route, reply);
    if (pathname === "/v1/public/config") return json(route, config());
    if (pathname === "/api/auth/sign-up/email") {
      state.signedIn = true;
      return json(route, { token: "t", user: { id: "u" } });
    }
    // The admin area has its own session, apart from `signedIn`.
    if (pathname === "/api/admin-auth/get-session") {
      const user = { id: "u", name: "Maya Chen", email: "maya@example.com" };
      return route.fulfill({ json: state.admin ? { session: { id: "s" }, user } : null });
    }
    if (pathname === "/api/admin-auth/sign-in/email") {
      state.admin = route.request().postDataJSON().password === "right-password";
      return state.admin
        ? json(route, { token: "t", user: { id: "u" } })
        : json(route, { message: "No" }, 401);
    }
    if (pathname === "/api/admin-auth/sign-out") {
      state.admin = false;
      return json(route, { success: true });
    }
    if (!state.signedIn) return json(route, { error: "Unauthorized" }, 401);
    if (pathname === "/v1/me") {
      return json(route, { id: "u", name: "Maya Chen", email: "maya@example.com", image: null });
    }
    if (pathname === "/v1/stats") {
      return json(route, {
        totalMeetings: state.meetings,
        totalDurationMs: 0,
        meetingsThisWeek: state.meetings,
        openActionItems: 0,
        processing: 0,
        usedMs: 0,
        limitMs: 3_600_000,
        ownKeyEnd: null,
      });
    }
    if (pathname === "/v1/action-items") return json(route, { items: [] });
    if (pathname === "/v1/meetings") return json(route, { items: [], nextCursor: null });
    if (pathname === "/v1/extension/token") {
      return json(route, { token: "extension-token", expiresAt: "2030-01-01T00:00:00.000Z" });
    }
    return json(route, { error: "Not found" }, 404);
  });
  return state;
}

export async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}
