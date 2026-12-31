import { listMeetingsInfiniteOptions, type MeetingList } from "@debrief/api-client";
import type { InfiniteData } from "@tanstack/react-query";
import { isProcessing } from "./format";

/** The meetings list, checked again and again while any meeting on it is being processed. */
export const meetingsQuery = (q?: string) => ({
  ...listMeetingsInfiniteOptions({ query: { q, limit: 20 } }),
  initialPageParam: undefined as unknown as string,
  getNextPageParam: (last: MeetingList) => last.nextCursor ?? undefined,
  refetchInterval: (query: { state: { data?: unknown } }) =>
    (query.state.data as InfiniteData<MeetingList> | undefined)?.pages.some((p) =>
      p.items.some((m) => isProcessing(m.status)),
    )
      ? 4000
      : (false as const),
});
