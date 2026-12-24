import {
  captureException,
  dedupeIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/browser";

/** Alerts us when a page breaks. Sends no clicks, page contents or details about the person. */
export function startErrorReports(dsn: string, release: string | null) {
  init({
    dsn,
    release: release ?? undefined,
    defaultIntegrations: false,
    environment: import.meta.env.MODE,
    // Leaves out errors from the visitor's other extensions.
    allowUrls: [window.location.origin],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    maxBreadcrumbs: 0,
    integrations: [globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    beforeSend(event) {
      // Messages can quote what was on the page, so quoted text stays here.
      for (const e of event.exception?.values ?? []) {
        e.value = e.value
          ?.split("\n")[0]
          ?.replace(/["'`“].*["'`”]/g, "[…]")
          .slice(0, 200);
      }
      return event;
    },
  });
}

export { captureException as reportError };
