import { type SendEventData, sendEvent } from "@debrief/api-client";
import type { AnyRouter } from "@tanstack/react-router";
import { detectDevice } from "./device";

type Event = SendEventData["body"];

/** Pages anyone can open. Addresses inside the dashboard name meetings, so they are never sent. */
const PAGES: Record<NonNullable<Event["page"]>, true> = {
  "/": true,
  "/signup": true,
  "/login": true,
  "/help": true,
  "/privacy": true,
};
const isPublicPage = (path: string): path is NonNullable<Event["page"]> => path in PAGES;

let enabled = Promise.resolve(false);
/** Kept in memory only, so nothing is stored on the visitor's device. */
let visitorId: string | undefined;

/** Where the visitor came from: the link's utm_source, or else the site that linked here. */
export function sourceOf(search: string, referrer: string, ownHost: string): string | undefined {
  const named = new URLSearchParams(search).get("utm_source");
  const host = URL.canParse?.(referrer) ? new URL(referrer).hostname : "";
  const source = (named || (host === ownHost ? "" : host)).toLowerCase();
  return /^[a-z0-9._-]{1,100}$/.test(source) ? source : undefined;
}

/** Counts something through our own API, which passes it on without the visitor's address. */
export async function track(event: Event["event"], details: Pick<Event, "page" | "source"> = {}) {
  try {
    if (!(await enabled)) return;
    // Missing in browsers from before 2022, which then go uncounted.
    visitorId ??= crypto.randomUUID();
    await sendEvent({ body: { event, visitorId, device: detectDevice(), ...details } });
  } catch {
    // Counting must never get in the visitor's way.
  }
}

/** Starts counting visits, unless analytics is off or the browser asks sites not to track. */
export function startAnalytics(config: Promise<{ analytics: boolean }>, router: AnyRouter) {
  const optedOut = "globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true;
  enabled = config.then(
    (c) => c.analytics && !optedOut,
    () => false,
  );
  let source = sourceOf(window.location.search, document.referrer, window.location.hostname);
  let last: string | undefined;
  router.subscribe("onResolved", ({ toLocation }) => {
    const page = toLocation.pathname;
    if (page === last) return;
    last = page;
    if (!isPublicPage(page)) return;
    void track("page viewed", { page, source });
    source = undefined;
  });
}
