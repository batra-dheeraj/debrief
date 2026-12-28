import { getOverviewOptions, type Overview } from "@debrief/api-client";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@debrief/ui/components/tabs";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Bars, DailyMeetings, Figure, Total } from "@/components/admin/figures";
import { LoadError } from "@/components/load-error";
import { Page, PageTitle } from "@/components/page";
import { formatWait } from "@/lib/format";

const RANGES = ["7", "30", "90"] as const;
type Range = (typeof RANGES)[number];

/** How the whole product is doing, in totals. The API checks who may see it, too. */
export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context }) => {
    if (!context.me.admin) throw notFound();
  },
  component: Admin,
});

function Admin() {
  const [days, setDays] = useState<Range>("30");
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const overview = useQuery({
    ...getOverviewOptions({ query: { days, timeZone } }),
    placeholderData: keepPreviousData,
  });
  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Admin</PageTitle>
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
            <Numbers data={overview.data} days={overview.data.daily.length} />
          </div>
        )}
      </div>
    </Page>
  );
}

function Numbers({ data, days }: { data: Overview; days: number }) {
  const { newAccounts, website, ready, failed } = data;
  const finished = ready + failed;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Total label="Website visits" value={website?.visits ?? null} days={days} />
        <Total label="New accounts" value={data.accounts} days={days} />
        <Total label="People who recorded" value={data.active} days={days} />
        <Total label="Meetings" value={data.meetings} days={days} />
      </dl>
      <Figure title="Meetings each day">
        {data.meetings.now ? (
          <DailyMeetings daily={data.daily} />
        ) : (
          <p className="text-sm text-muted-foreground">No meetings in this period.</p>
        )}
      </Figure>
      <div className="grid gap-4 lg:grid-cols-3">
        <Figure title="How far new accounts get">
          <Bars
            whole={newAccounts.total}
            rows={[
              { name: "Signed up", value: newAccounts.total },
              { name: "Recorded a meeting", value: newAccounts.recorded },
              { name: "Got notes", value: newAccounts.gotNotes },
              { name: "Opened notes", value: newAccounts.openedNotes },
              { name: "Recorded again", value: newAccounts.recordedAgain },
            ]}
          />
        </Figure>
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
                whole={website.visits.now}
                rows={website.sources.map(({ source, visits }) => ({
                  name: source ?? "Unknown or direct",
                  value: visits,
                }))}
              />
              <p className="mt-4 text-sm text-muted-foreground">
                {website.installClicks.toLocaleString()} went on to click Add to Chrome.
              </p>
            </>
          )}
        </Figure>
        <Figure title="Processing">
          <dl className="space-y-3 text-sm">
            {[
              ["Notes ready", ready.toLocaleString()],
              ["Failed", failed.toLocaleString()],
              ["Success rate", finished ? `${Math.round((ready / finished) * 100)}%` : "—"],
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
        Deleted accounts and meetings aren’t counted. Visits and opened notes are counted from 29
        December 2026.
      </p>
    </div>
  );
}
