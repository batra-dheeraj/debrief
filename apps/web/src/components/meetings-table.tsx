import {
  listMeetingsInfiniteOptions,
  type MeetingList,
  type MeetingStatus,
} from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Input } from "@debrief/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@debrief/ui/components/select";
import { Skeleton } from "@debrief/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@debrief/ui/components/table";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { AudioLines, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { formatDate, formatDuration, isProcessing, STATUS_LABEL } from "@/lib/format";
import { StatusBadge } from "./status-badge";

const STATUSES = Object.keys(STATUS_LABEL) as MeetingStatus[];

export function MeetingsTable() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<MeetingStatus | "all">("all");
  const deferredQ = useDeferredValue(q.trim());

  const query = useInfiniteQuery({
    ...listMeetingsInfiniteOptions({
      query: {
        q: deferredQ || undefined,
        status: status === "all" ? undefined : status,
        limit: 20,
      },
    }),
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
    <div className="flex flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search titles and transcripts…"
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as MeetingStatus | "all")}>
          <SelectTrigger className="w-40" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted">
            <TableRow>
              <TableHead>Meeting</TableHead>
              <TableHead className="hidden md:table-cell">Date</TableHead>
              <TableHead className="hidden sm:table-cell">Duration</TableHead>
              <TableHead className="hidden lg:table-cell">Speakers</TableHead>
              <TableHead className="hidden lg:table-cell">Open actions</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isPending ? (
              Array.from({ length: 5 }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton rows
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : meetings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-48 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <AudioLines className="size-8" />
                    {deferredQ || status !== "all" ? (
                      <p>No meetings match your filters.</p>
                    ) : (
                      <>
                        <p className="font-medium text-foreground">No meetings yet</p>
                        <p className="text-sm">
                          Join a Google Meet and click “Record with Debrief” in the extension.
                        </p>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              meetings.map((m) => (
                <TableRow
                  key={m.id}
                  className="cursor-pointer"
                  onClick={() =>
                    navigate({ to: "/meetings/$meetingId", params: { meetingId: m.id } })
                  }
                >
                  <TableCell className="max-w-[28rem]">
                    {/* The link is for the keyboard and new tabs; the whole row takes clicks. */}
                    <Link
                      to="/meetings/$meetingId"
                      params={{ meetingId: m.id }}
                      onClick={(e) => e.stopPropagation()}
                      className="block truncate rounded-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      {m.title}
                    </Link>
                    {m.tldr ? (
                      <div className="truncate text-sm text-muted-foreground">{m.tldr}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                    {formatDate(m.startedAt)}
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">
                    {formatDuration(m.durationMs)}
                  </TableCell>
                  <TableCell className="hidden tabular-nums lg:table-cell">
                    {m.speakerCount || "—"}
                  </TableCell>
                  <TableCell className="hidden tabular-nums lg:table-cell">
                    {m.openActionItems || "—"}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={m.status} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="self-center"
          onClick={() => query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
        >
          {query.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}
