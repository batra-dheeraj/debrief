import "@debrief/ui/globals.css";
import {
  configureApiClient,
  errorMessage,
  getPublicConfigOptions,
  isApiError,
} from "@debrief/api-client";
import { TooltipProvider } from "@debrief/ui/components/tooltip";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { PageError } from "./components/page-error";
import { startAnalytics } from "./lib/analytics";
import { API_URL } from "./lib/config";
import { routeTree } from "./routeTree.gen";

configureApiClient({ baseUrl: API_URL });

const queryClient = new QueryClient({
  // Every failed change says so. Set `meta: { inlineError: true }` where the page shows it itself.
  mutationCache: new MutationCache({
    onError: (err, _vars, _result, mutation) => {
      if (!mutation.meta?.inlineError) toast.error(errorMessage(err));
    },
  }),
  defaultOptions: { queries: { staleTime: 10_000, retry: 1 } },
});

const config = queryClient.fetchQuery(getPublicConfigOptions());

/** Loaded after the page, and only when alerts are on, so it never slows anyone down. */
const reports = config
  .then(async ({ sentryDsn, release }) => {
    if (!sentryDsn) return null;
    const { startErrorReports, reportError } = await import("./lib/error-reports");
    startErrorReports(sentryDsn, release);
    return reportError;
  })
  .catch(() => null);
// React keeps errors it handles to itself, so they need passing on. Not the API's own answers, such
// as "Meeting not found": the page shows those, and the server reports its failures itself.
const onReactError = (err: unknown) => {
  if (isApiError(err)) return;
  void reports.then((report) => report?.(err));
};

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: PageError,
});

startAnalytics(config, router);

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

createRoot(root, { onCaughtError: onReactError, onUncaughtError: onReactError }).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
