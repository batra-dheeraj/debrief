import { Button } from "@debrief/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DeleteAccount } from "@/components/delete-account";
import { OwnKeyCard } from "@/components/own-key-card";
import { Page, PageTitle } from "@/components/page";
import { SettingsSection } from "@/components/settings-section";
import { clicks } from "@/lib/analytics";

export const Route = createFileRoute("/_app/settings")({
  component: Settings,
});

function Settings() {
  const { me } = Route.useRouteContext();
  return (
    <Page>
      <PageTitle>Settings</PageTitle>
      <p className="mt-1 text-sm text-muted-foreground">
        Signed in as {me.name} ({me.email})
      </p>
      <div className="mt-2 divide-y">
        <OwnKeyCard />
        <SettingsSection
          title="Chrome extension"
          description="Record Google Meet calls straight into Debrief."
        >
          <Button asChild variant="outline">
            <Link {...clicks("settings connect extension")} to="/extension/connect">
              Connect extension
            </Link>
          </Button>
        </SettingsSection>
        <DeleteAccount email={me.email} />
      </div>
    </Page>
  );
}
