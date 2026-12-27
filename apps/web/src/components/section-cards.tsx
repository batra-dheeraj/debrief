import { getStatsOptions, type Stats } from "@debrief/api-client";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@debrief/ui/components/card";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { OWN_KEY_HASH } from "@/components/own-key-card";
import { formatDuration } from "@/lib/format";

function usageText(stats: Stats | undefined) {
  if (stats?.limitMs == null) return "Total audio recorded";
  const limit = Math.round(stats.limitMs / 60_000);
  if (stats.usedMs >= stats.limitMs)
    return stats.ownKeyEnd ? (
      `All ${limit} minutes used. Now using your AssemblyAI key.`
    ) : (
      <span>
        All {limit} minutes used.{" "}
        <Link to="/settings" hash={OWN_KEY_HASH} className="underline underline-offset-4">
          Add your own key
        </Link>{" "}
        to keep recording.
      </span>
    );
  return `${Math.ceil(stats.usedMs / 60_000)} of ${limit} minutes used`;
}

/** Stat cards, adapted from the shadcn dashboard-01 block. */
export function SectionCards() {
  const { data, isPending } = useQuery({
    ...getStatsOptions(),
    refetchInterval: (q) => ((q.state.data?.processing ?? 0) > 0 ? 5000 : false),
  });

  const cards = [
    {
      label: "Meetings recorded",
      value: data?.totalMeetings.toLocaleString(),
      footer: `${data?.meetingsThisWeek ?? 0} in the last 7 days`,
    },
    {
      label: "Time captured",
      value: formatDuration(data?.totalDurationMs),
      footer: usageText(data),
    },
    {
      label: "Open action items",
      value: data?.openActionItems.toLocaleString(),
      footer: "Across all meeting notes",
    },
    {
      label: "Processing",
      value: data?.processing.toLocaleString(),
      footer: "Uploading, transcribing or writing notes",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 px-4 lg:px-6 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} className="@container/card">
          <CardHeader>
            <CardDescription>{c.label}</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
              {isPending ? <Skeleton className="h-8 w-20" /> : c.value}
            </CardTitle>
          </CardHeader>
          <CardFooter className="text-sm text-muted-foreground">{c.footer}</CardFooter>
        </Card>
      ))}
    </div>
  );
}
