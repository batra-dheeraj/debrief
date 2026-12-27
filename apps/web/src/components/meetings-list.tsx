import { listMeetingsInfiniteOptions, type Meeting, type MeetingList } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Input } from "@debrief/ui/components/input";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert, Loader2, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { formatDuration, formatWhen, groupByDay, isProcessing, STATUS_LABEL } from "@/lib/format";
import { LoadError } from "./load-error";

export function MeetingsList() {
  const [q, setQ] = useState("");
  const deferredQ = useDeferredValue(q.trim());
  const query = useInfiniteQuery({
    ...listMeetingsInfiniteOptions({ query: { q: deferredQ || undefined, limit: 20 } }),
    initialPageParam: undefined as unknown as string,
    getNextPageParam: (last: MeetingList) => last.nextCursor ?? undefined,
    refetchInterval: (q) =>
      (q.state.data as InfiniteData<MeetingList> | undefined)?.pages.some((p) =>
        p.items.some((m) => isProcessing(m.status)),
      )
        ? 4000
        : false,
  });
  const data = query.data as InfiniteData<MeetingList> | undefined;
  const meetings = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-8">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search meetings"
          placeholder="Search titles and transcripts"
          className="h-11 rounded-full border-transparent bg-muted pl-10 shadow-none"
        />
      </div>

      {query.isPending ? (
        <div className="space-y-6" role="status" aria-label="Loading meetings">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="space-y-2">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : !data ? (
        <LoadError what="meetings" onRetry={() => query.refetch()} />
      ) : meetings.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-medium">{deferredQ ? "Nothing found" : "No meetings yet"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {deferredQ
              ? "Try another word from the title or the conversation."
              : "Join a Google Meet and click “Record with Debrief” in the extension."}
          </p>
        </div>
      ) : (
        groupByDay(meetings).map(({ label, items }) => (
          <section key={label}>
            <h2 className="mb-1 text-sm text-muted-foreground">{label}</h2>
            <ul className="-mx-3">
              {items.map((m) => (
                <li key={m.id}>
                  <MeetingRow meeting={m} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {query.hasNextPage ? (
        <div className="text-center">
          <Button
            variant="outline"
            onClick={() => query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {query.isFetchingNextPage ? "Loading…" : "Show older meetings"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function MeetingRow({ meeting: m }: { meeting: Meeting }) {
  return (
    <Link
      to="/meetings/$meetingId"
      params={{ meetingId: m.id }}
      className="flex items-start gap-6 rounded-xl p-3 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{m.title}</span>
        <Subtitle meeting={m} />
      </span>
      <span className="shrink-0 text-right text-sm text-muted-foreground">
        <span className="block leading-6">{formatWhen(m.startedAt)}</span>
        <span className="block">
          {m.openActionItems ? (
            <span className="hidden sm:inline">
              {m.openActionItems} {m.openActionItems === 1 ? "to-do" : "to-dos"} ·{" "}
            </span>
          ) : null}
          {formatDuration(m.durationMs)}
        </span>
      </span>
    </Link>
  );
}

/** What the meeting was about. Its status shows only while there is something to wait for or fix. */
function Subtitle({ meeting: m }: { meeting: Meeting }) {
  if (m.status === "failed") {
    return (
      <span className="flex items-center gap-1.5 text-sm text-destructive">
        <CircleAlert className="size-3.5 shrink-0" /> Didn’t finish. Open to fix.
      </span>
    );
  }
  if (isProcessing(m.status)) {
    return (
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 className="size-3.5 shrink-0 motion-safe:animate-spin" /> {STATUS_LABEL[m.status]}…
      </span>
    );
  }
  return m.tldr ? (
    <span className="block truncate text-sm text-muted-foreground">{m.tldr}</span>
  ) : null;
}
