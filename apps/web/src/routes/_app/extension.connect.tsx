import { createFileRoute } from "@tanstack/react-router";
import { SetupSteps } from "@/components/setup-steps";
import { SiteHeader } from "@/components/site-header";

/** The extension opens this URL after it is installed, so keep the path stable. */
export const Route = createFileRoute("/_app/extension/connect")({
  component: () => (
    <>
      <SiteHeader title="Chrome extension" />
      <SetupSteps title="Set up Debrief" />
    </>
  ),
});
