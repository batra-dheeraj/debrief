import { type SendEventData, sendEvent } from "@debrief/api-client";
import type { AnyRouter } from "@tanstack/react-router";
import type { RefCallback } from "react";
import { detectDevice } from "./device";

type Event = SendEventData["body"];
type Details = Omit<Event, "event" | "visitorId" | "device">;
type Name = NonNullable<Event["name"]>;

/** Pages anyone can open. Only these say where a visitor came from. */
const PUBLIC_PAGES = ["/", "/signup", "/login", "/help", "/privacy"] as const;
const DASHBOARD_PAGES = ["/meetings", "/settings", "/extension/connect"] as const;

/** The kind of page. A meeting's own address is never sent, and unknown pages aren't counted. */
export function pageOf(path: string): Event["page"] {
  const known = [...PUBLIC_PAGES, ...DASHBOARD_PAGES].find((p) => p === path);
  return known ?? (/^\/meetings\/[^/]+$/.test(path) ? "/meetings/one" : undefined);
}
const isPublic = (page: Event["page"]) => PUBLIC_PAGES.some((p) => p === page);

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

const OWN_BROWSER = "debrief:own-browser";
/** Called in the admin area: whoever runs Debrief isn't a visitor. */
export const stopCountingThisBrowser = () => localStorage.setItem(OWN_BROWSER, "1");

/** Counts something through our own API, which passes it on without the visitor's address. */
export async function track(event: Event["event"], details: Details = {}) {
  try {
    if (!(await enabled) || localStorage.getItem(OWN_BROWSER)) return;
    // Missing in browsers from before 2022, which then go uncounted.
    visitorId ??= crypto.randomUUID();
    await sendEvent({
      body: { event, visitorId, device: detectDevice(), ...details },
      // Lets it finish when the click leads to another site.
      keepalive: true,
    });
  } catch {
    // Counting must never get in the visitor's way.
  }
}

const counted = new Set<string>();

/** For things that are shown, not done: counts them once, however often the page draws them. */
export function trackOnce(event: Event["event"], details: Details = {}) {
  const id = [event, details.place, details.name].join();
  if (counted.has(id)) return;
  counted.add(id);
  void track(event, details);
}

/** Marks a button or link, as in `<Button {...clicks("retry meeting")}>`, to count its clicks. */
export const clicks = (name: Name) => ({ "data-track": name });

const seenRefs = new Map<Name, RefCallback<HTMLElement>>();

/** Counts a part of a page once it reaches the middle of the screen, as in `ref={seenRef("demo")}`. */
export function seenRef(name: Name) {
  const ref: RefCallback<HTMLElement> =
    seenRefs.get(name) ??
    ((el) => {
      if (!el) return;
      const watch = new IntersectionObserver(
        ([e]) => {
          if (!e?.isIntersecting) return;
          trackOnce("section seen", { name });
          watch.disconnect();
        },
        { rootMargin: "-30% 0px" },
      );
      watch.observe(el);
      return () => watch.disconnect();
    });
  // Kept, because React would start over whenever it got a new function.
  seenRefs.set(name, ref);
  return ref;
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
  // One listener for every marked element, and early, because some disappear when clicked.
  document.addEventListener(
    "click",
    (e) => {
      const marked = e.target instanceof Element && e.target.closest("[data-track]");
      // The API turns away any name that isn't on its list.
      if (marked) void track("clicked", { name: marked.getAttribute("data-track") as Name });
    },
    { capture: true },
  );
  router.subscribe("onResolved", ({ toLocation }) => {
    if (toLocation.pathname === last) return;
    last = toLocation.pathname;
    const page = pageOf(last);
    if (!page) return;
    if (!isPublic(page)) return void track("page viewed", { page });
    void track("page viewed", { page, source });
    source = undefined;
  });
}
