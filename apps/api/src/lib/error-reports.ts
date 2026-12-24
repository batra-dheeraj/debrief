import * as Sentry from "@sentry/node";
import { env } from "../env.js";

/** By default this SDK sends request bodies, AI prompts and user details. We send none of it. */
const COLLECT_NOTHING: Sentry.NodeOptions["dataCollection"] = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  genAI: { inputs: false, outputs: false },
};

/**
 * Error messages can quote what was being processed, such as a line of someone's notes. Keep the
 * first line without its quoted parts; the error's type and stack say the rest.
 */
export function withoutContent(message: string): string {
  return (message.split("\n")[0] ?? "")
    .replace(/(["'`“])(?:(?!\1).)*(?:["'`”]|$)/g, "[…]")
    .replace(/[[{].*(?=[\]}]|$)/, (part) => (part.startsWith("[…") ? part : "{…"))
    .slice(0, 200);
}

/** Starts error alerts. Without SENTRY_DSN nothing is loaded or sent. */
export function startErrorReports(options: Partial<Sentry.NodeOptions> = {}) {
  const dsn = env().SENTRY_DSN;
  if (!dsn) return;
  // Only crash handling: the default integrations would also watch requests, queries and AI calls.
  Sentry.initWithoutDefaultIntegrations({
    dsn,
    environment: env().NODE_ENV,
    release: env().RAILWAY_DEPLOYMENT_ID,
    dataCollection: COLLECT_NOTHING,
    maxBreadcrumbs: 0,
    integrations: [
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.onUnhandledRejectionIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      // Shows the failing line of our own (public) code.
      Sentry.contextLinesIntegration(),
    ],
    beforeSend(event) {
      for (const e of event.exception?.values ?? []) e.value = withoutContent(e.value ?? "");
      return event;
    },
    ...options,
  });
}

/** Logs an error and alerts us. `tags` may hold ids, never names or content. */
export function reportError(where: string, err: unknown, tags: { meetingId?: string } = {}) {
  console.error(`[${where}]`, ...Object.values(tags), err instanceof Error ? err.message : err);
  Sentry.captureException(err, { tags: { where, ...tags } });
}

export const stopErrorReports = () => Sentry.close(2000);
