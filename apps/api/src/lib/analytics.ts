import { env } from "../env.js";
import type { USER_EVENTS, VISITOR_EVENTS } from "./event-names.js";

/** Everything we count. Properties hold numbers and fixed words, never names or meeting content. */
export type AnalyticsEvent =
  | (typeof VISITOR_EVENTS)[number]
  | (typeof USER_EVENTS)[number]
  | "account created"
  | "extension connected"
  | "recording started"
  | "recording uploaded"
  | "transcript ready"
  | "notes ready"
  | "meeting failed"
  | "notes exported"
  | "to-do ticked"
  | "key saved"
  | "key rejected"
  | "key removed";
type Properties = Record<string, string | number | boolean | null | undefined>;

const sending = new Set<Promise<void>>();

/** Sends in the background. Analytics may lose an event, but must never break or slow the product. */
function send(event: string, distinctId: string, properties: Properties, secondsAgo = 0) {
  const { POSTHOG_KEY, POSTHOG_REGION } = env();
  if (!POSTHOG_KEY) return;
  const request = fetch(`https://${POSTHOG_REGION}.i.posthog.com/i/v0/e/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      event,
      distinct_id: distinctId,
      timestamp: new Date(Date.now() - secondsAgo * 1000).toISOString(),
      // The address PostHog sees is our server's, so looking up its place would mislead.
      properties: { ...properties, $geoip_disable: true },
    }),
    signal: AbortSignal.timeout(5000),
  })
    .then((res) => {
      if (!res.ok) throw new Error(`PostHog ${res.status}`);
    })
    .catch((err) => console.warn("[analytics]", err instanceof Error ? err.message : err))
    .finally(() => sending.delete(request));
  sending.add(request);
}

/** Counts something a signed-in user did, or that happened to their recording. */
export function track(
  userId: string,
  event: AnalyticsEvent,
  properties: Properties = {},
  secondsAgo = 0,
) {
  send(event, userId, properties, secondsAgo);
}

/** Counts something a visitor did before signing in. `visitorId` lasts until the page is closed. */
export function trackVisitor(visitorId: string, event: AnalyticsEvent, properties: Properties) {
  send(event, visitorId, { ...properties, $process_person_profile: false });
}

/** Joins what a visitor did to the account they then signed in to. */
export function linkVisitor(visitorId: string, userId: string) {
  send("$identify", userId, { $anon_distinct_id: visitorId });
}

/** Removes a deleted user and their events from PostHog. Safe to repeat; throws so it is retried. */
export async function deleteAnalytics(userId: string) {
  const e = env();
  if (!e.POSTHOG_KEY) return;
  const res = await fetch(
    `https://${e.POSTHOG_REGION}.posthog.com/api/projects/${e.POSTHOG_PROJECT_ID}/persons/bulk_delete/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${e.POSTHOG_PERSONAL_API_KEY}`,
      },
      body: JSON.stringify({ distinct_ids: [userId], delete_events: true }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!res.ok) throw new Error(`PostHog deletion ${res.status}`);
  // PostHog answers 202 even when some of it failed.
  const { deletion_errors } = (await res.json()) as { deletion_errors?: unknown[] };
  if (deletion_errors?.length) throw new Error("PostHog deletion incomplete");
}

/** Runs a query (HogQL) in PostHog. Build it from our own numbers and words only. */
export async function queryAnalytics<Row extends unknown[]>(query: string): Promise<Row[]> {
  const e = env();
  const res = await fetch(
    `https://${e.POSTHOG_REGION}.posthog.com/api/projects/${e.POSTHOG_PROJECT_ID}/query/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${e.POSTHOG_PERSONAL_API_KEY}`,
      },
      body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) throw new Error(`PostHog query ${res.status}`);
  return ((await res.json()) as { results: Row[] }).results;
}

/** Lets the last events leave before the server stops. */
export const stopAnalytics = () => Promise.all(sending);
