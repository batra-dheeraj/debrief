import { Button } from "@debrief/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@debrief/ui/components/card";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { OwnKeyCard } from "@/components/own-key-card";
import { SiteHeader } from "@/components/site-header";
import { API_URL } from "@/lib/config";

export const Route = createFileRoute("/_app/settings")({
  component: Settings,
});

function Settings() {
  const { me } = Route.useRouteContext();
  const { theme, setTheme } = useTheme();
  return (
    <>
      <SiteHeader title="Settings" />
      <div className="grid gap-4 p-4 lg:max-w-3xl lg:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Signed in as {me.email}</CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              <span className="text-muted-foreground">Name:</span> {me.name}
            </p>
          </CardContent>
        </Card>
        <OwnKeyCard />
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-2">
            {(["light", "dark", "system"] as const).map((t) => (
              <Button
                key={t}
                variant={theme === t ? "default" : "outline"}
                onClick={() => setTheme(t)}
              >
                {t[0]?.toUpperCase() + t.slice(1)}
              </Button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Chrome extension</CardTitle>
            <CardDescription>Record Google Meet calls straight into Debrief.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/extension/connect">Connect extension</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>API</CardTitle>
            <CardDescription>
              The Debrief REST API is described by an OpenAPI 3.1 spec.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer">
                Open API reference
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
