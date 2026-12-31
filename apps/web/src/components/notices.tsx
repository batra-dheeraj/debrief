import type { Meeting, MeetingList, SendEventData, Stats } from "@debrief/api-client";
import { Panel } from "@debrief/ui/components/panel";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight, FileText, KeyRound, Loader2, type LucideIcon, Mic } from "lucide-react";
import { useEffect, useRef } from "react";
import { OWN_KEY_HASH } from "@/components/own-key-card";
import { track, trackOnce } from "@/lib/analytics";
import { CUT_MEETING_ID, cutNotesOpened } from "@/lib/cut-notes";
import { isProcessing } from "@/lib/format";
import { meetingsQuery } from "@/lib/meetings-query";
import { useSeen } from "@/lib/use-seen";

type OfferPlace = NonNullable<SendEventData["body"]["place"]>;

type Notice = {
  id: string;
  title: string;
  detail: string;
  icon: LucideIcon;
  /** Where the row leads. Without it there is nothing to do but wait. */
  to?: Pick<LinkProps, "to" | "params" | "hash">;
  /** Set when this offers a key, so we can count who sees it and who follows it. */
  offer?: OfferPlace;
};

/**
 * The one place for things that need the reader's attention, most important first. Add new kinds
 * here instead of putting another card on the page. The whole row is the button, and there is no
 * close button: a row leaves once it is dealt with, and the panel leaves with the last one.
 */
export function Notices({ stats }: { stats?: Stats }) {
  const notices = [useCutNotes(), keyNotice("dashboard", stats)].filter((n) => n !== null);
  return <NoticePanel label="Needs your attention" notices={notices} />;
}

/** For new users: the same offer as on the dashboard, below the steps that matter more. */
export function OwnKeyOffer({ stats }: { stats?: Stats }) {
  const notice = keyNotice("setup", stats);
  return <NoticePanel label="Optional" notices={notice ? [notice] : []} />;
}

function NoticePanel({ label, notices }: { label: string; notices: Notice[] }) {
  if (notices.length === 0) return null;
  return (
    <Panel role="region" aria-label={label}>
      <ul>
        {notices.map((n) => (
          <Item key={n.id} notice={n} />
        ))}
      </ul>
    </Panel>
  );
}

function Item({ notice }: { notice: Notice }) {
  const { to, offer } = notice;
  const ref = useRef<HTMLLIElement>(null);
  const seen = useSeen(ref);
  useEffect(() => {
    if (seen && offer) trackOnce("key offer seen", { place: offer });
  }, [seen, offer]);
  return (
    <li ref={ref} className="group">
      {to ? (
        <Link
          {...to}
          onClick={() => {
            if (offer) void track("key offer clicked", { place: offer });
          }}
          className="flex items-center gap-4 pl-5 outline-none transition-colors hover:bg-secondary focus-visible:bg-secondary"
        >
          <Row notice={notice} />
        </Link>
      ) : (
        <div className="flex items-center gap-4 pl-5">
          <Row notice={notice} />
        </div>
      )}
    </li>
  );
}

function Row({ notice: { icon: Icon, title, detail, to } }: { notice: Notice }) {
  return (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-primary">
        <Icon className={to ? "size-5" : "size-5 motion-safe:animate-spin"} aria-hidden />
      </span>
      {/* The line starts at the text, so the rows read as one list. */}
      <span className="flex min-w-0 flex-1 items-center gap-3 border-b py-4 pr-5 group-last:border-b-0">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted-foreground">{detail}</span>
        </span>
        {to ? <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
      </span>
    </>
  );
}

/**
 * Offers a key from day one, so nobody is stopped later. Only someone who can't record any more is
 * told about the limit.
 */
function keyNotice(place: OfferPlace, stats?: Stats): Notice | null {
  if (stats?.limitMs == null || stats.ownKeyEnd) return null;
  const to = { to: "/settings", hash: OWN_KEY_HASH } as const;
  return stats.usedMs < stats.limitMs
    ? {
        id: "own-key",
        title: "Add your own AssemblyAI key",
        detail: "Optional, and free to start. It keeps you recording without a break.",
        icon: KeyRound,
        offer: place,
        to,
      }
    : {
        id: "own-key",
        title: "You’re out of recording time",
        detail: "Add your own AssemblyAI key to keep going. It’s free to start.",
        icon: Mic,
        offer: "out of time",
        to,
      };
}

/** Says sorry to the one person it happened to, until they have opened the full notes. */
function useCutNotes(): Notice | null {
  const { data } = useInfiniteQuery(meetingsQuery());
  const meetings = (data as InfiniteData<MeetingList> | undefined)?.pages.flatMap((p) => p.items);
  const m: Meeting | undefined = meetings?.find(({ id }) => id === CUT_MEETING_ID);
  if (cutNotesOpened() || !m || (m.status !== "ready" && !isProcessing(m.status))) return null;
  const ready = m.status === "ready";
  return {
    id: "cut-notes",
    title: ready ? "Your full notes are ready" : "We’re writing your full notes",
    detail: `Sorry, we missed the end of “${m.title}” the first time.`,
    icon: ready ? FileText : Loader2,
    to: ready ? { to: "/meetings/$meetingId", params: { meetingId: m.id } } : undefined,
  };
}
