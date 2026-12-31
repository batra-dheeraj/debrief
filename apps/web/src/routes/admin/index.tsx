import { getOverviewOptions, getOverviewQueryKey, type Overview } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Logo } from "@debrief/ui/components/logo";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@debrief/ui/components/tabs";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { LogOut as LogOutIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  Bars,
  Figure,
  Funnel,
  percent,
  Retention,
  Stuck,
  Total,
} from "@/components/admin/figures";
import { LoadError } from "@/components/load-error";
import { PageTitle } from "@/components/page";
import { adminAuthClient } from "@/lib/auth-client";
import { formatWait } from "@/lib/format";

const RANGES = ["7", "30", "90"] as const;
type Range = (typeof RANGES)[number];

/** How the whole product is doing, in totals. It has its own sign-in, apart from the dashboard. */
export const Route = createFileRoute("/admin/")({
  beforeLoad: async () => {
    const { data } = await adminAuthClient.getSession();
    if (!data) throw redirect({ to: "/admin/login" });
    return { email: data.user.email };
  },
  component: Admin,
});

function LogOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const signedOut = await adminAuthClient.signOut().then(
          (res) => !res.error,
          () => false,
        );
        setPending(false);
        if (!signedOut) {
          toast.error("Couldn’t log you out. You’re still signed in. Please try again.");
          return;
        }
        queryClient.removeQueries({ queryKey: getOverviewQueryKey() });
        navigate({ to: "/admin/login" });
      }}
    >
      <LogOutIcon /> Log out
    </Button>
  );
}

function Admin() {
  const { email } = Route.useRouteContext();
  const [days, setDays] = useState<Range>("30");
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const overview = useQuery({
    ...getOverviewOptions({ query: { days, timeZone } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5 lg:px-10">
          <Logo />
          <span className="text-sm text-muted-foreground">Admin</span>
          <span className="ml-auto hidden truncate text-sm text-muted-foreground sm:block">
            {email}
          </span>
          <div className="ml-auto sm:ml-0">
            <LogOut />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pt-6 pb-20 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <PageTitle>Overview</PageTitle>
          <Tabs value={days} onValueChange={(v) => setDays(v as Range)}>
            <TabsList aria-label="Period">
              {RANGES.map((range) => (
                <TabsTrigger key={range} value={range}>
                  {range} days
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className="mt-6">
          {overview.isPending ? (
            <div className="space-y-4" role="status" aria-label="Loading numbers">
              <Skeleton className="h-28 w-full rounded-panel" />
              <Skeleton className="h-72 w-full rounded-panel" />
            </div>
          ) : overview.isError ? (
            <LoadError what="numbers" onRetry={() => overview.refetch()} />
          ) : (
            <div className={overview.isPlaceholderData ? "opacity-60" : undefined}>
              <Numbers data={overview.data} />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Numbers({ data }: { data: Overview }) {
  const { active, accounts, funnels, website, ready, failed } = data;
  const nextWeek = data.retention.map((w) => w.returned[1]);
  const total = (key: "of" | "back") => nextWeek.reduce((n, w) => n + (w?.[key] ?? 0), 0);
  const count = (n: number) => n.toLocaleString();
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Total
          label="DAU (today)"
          value={count(active.day.now)}
          note={`${count(active.day.before)} yesterday`}
        />
        <Total
          label="WAU (7 days)"
          value={count(active.week.now)}
          note={`${count(active.week.before)} before`}
        />
        <Total
          label="MAU (30 days)"
          value={count(active.month.now)}
          note={`${count(active.month.before)} before`}
        />
        <Total
          label="New accounts"
          value={count(accounts.now)}
          note={`${count(accounts.before)} before`}
        />
        <Total
          label="Overall conversion"
          value={percent(funnels.overall[3], funnels.overall[0])}
          note="Visit to notes"
        />
        <Total
          label="Retention"
          value={percent(total("back"), total("of"))}
          note="Back in week 1"
        />
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <Funnel
          title="Overall conversion"
          counts={funnels.overall}
          steps={["Visited", "Signed up", "Recorded a meeting", "Got notes"]}
        />
        <Activity daily={data.daily} />
        <Funnel
          title="Signing up"
          counts={funnels.website}
          steps={["Visited", "Opened sign-up", "Started signing up", "Signed up"]}
        />
        <Funnel
          title="Setting up"
          counts={funnels.setup}
          steps={[
            "Opened setup",
            "Has the extension",
            "Connected it",
            "Recorded a meeting",
            "Got notes",
          ]}
        />
        <Funnel
          title="Each recording"
          counts={funnels.recording}
          steps={["Started", "Uploaded", "Transcribed", "Notes ready"]}
        />
        <Funnel
          title="Using notes"
          counts={funnels.notes}
          steps={["Got notes", "Opened them", "Did something with them", "Recorded again"]}
        />
        <Funnel
          title="Adding an AssemblyAI key"
          counts={funnels.key}
          steps={[
            "Saw the offer",
            "Clicked it",
            "Saw the instructions",
            "Went to AssemblyAI",
            "Saved a key",
          ]}
          note={`People with a key saved now: ${count(data.savedKeys)}`}
        />
        <Stuck stuck={data.stuck} />
      </div>
      <Figure title="Retention: who comes back">
        <Retention weeks={data.retention} />
      </Figure>
      <div className="grid gap-4 lg:grid-cols-2">
        <Figure title="Where visitors come from">
          {!website ? (
            <p className="text-sm text-muted-foreground">
              Website numbers didn’t load. Check the PostHog settings on the server.
            </p>
          ) : website.sources.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visits in this period.</p>
          ) : (
            <>
              <Bars
                whole={website.visits}
                rows={website.sources.map(({ source, visits }) => ({
                  name: source ?? "Unknown or direct",
                  value: visits,
                }))}
              />
              <p className="mt-4 text-sm text-muted-foreground">
                Clicked Add to Chrome: {count(website.installClicks)}
              </p>
            </>
          )}
        </Figure>
        <Figure title="Processing">
          <dl className="space-y-3 text-sm">
            {[
              ["Notes ready", count(ready)],
              ["Failed", count(failed)],
              ["Success rate", percent(ready, ready + failed)],
              ["Typical wait for notes", formatWait(data.notesSeconds)],
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </Figure>
      </div>
      <p className="text-sm text-muted-foreground">
        Active means they recorded a meeting, or used the dashboard or extension. Most steps are
        counted from 31 December 2026; before that, active means recorded. Deleted accounts and
        meetings aren’t counted.
      </p>
    </div>
  );
}
