import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/page";
import { SetupSteps } from "@/components/setup-steps";

/** The extension opens this URL after it is installed, so keep the path stable. */
export const Route = createFileRoute("/_app/extension/connect")({
  component: () => (
    <Page narrow>
      <SetupSteps title="Set up Debrief" />
    </Page>
  ),
});
