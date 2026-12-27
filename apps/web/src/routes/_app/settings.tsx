import { Button } from "@debrief/ui/components/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { OwnKeyCard } from "@/components/own-key-card";
import { Page, PageTitle } from "@/components/page";
import { SettingsSection } from "@/components/settings-section";
import { API_URL } from "@/lib/config";

export const Route = createFileRoute("/_app/settings")({
  component: Settings,
});

function Settings() {
  const { me } = Route.useRouteContext();
  const { theme, setTheme } = useTheme();
  return (
    <Page>
      <PageTitle>Settings</PageTitle>
      <p className="mt-1 text-sm text-muted-foreground">
        Signed in as {me.name} ({me.email})
      </p>
      <div className="mt-2 divide-y">
        <SettingsSection title="Appearance">
          <div className="flex gap-2">
            {(["light", "dark", "system"] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={theme === t ? "secondary" : "ghost"}
                aria-pressed={theme === t}
                onClick={() => setTheme(t)}
              >
                {t[0]?.toUpperCase() + t.slice(1)}
              </Button>
            ))}
          </div>
        </SettingsSection>
        <OwnKeyCard />
        <SettingsSection
          title="Chrome extension"
          description="Record Google Meet calls straight into Debrief."
        >
          <Button asChild variant="outline">
            <Link to="/extension/connect">Connect extension</Link>
          </Button>
        </SettingsSection>
        <SettingsSection title="For developers" description="Build on Debrief with its API.">
          <Button asChild variant="outline">
            <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer">
              Open API reference
            </a>
          </Button>
        </SettingsSection>
      </div>
    </Page>
  );
}
