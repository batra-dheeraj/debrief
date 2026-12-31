import type { Overview } from "@debrief/api-client";
import { Panel } from "@debrief/ui/components/panel";
import { Tabs, TabsList, TabsTrigger } from "@debrief/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@debrief/ui/components/tooltip";
import { TrendingDown } from "lucide-react";
import { type ReactNode, useState } from "react";

export function Figure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className="p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </Panel>
  );
}

/** One headline number, with a short note under it. */
export function Total({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Panel className="p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
      <dd className="mt-1 text-sm text-muted-foreground">{note}</dd>
    </Panel>
  );
}

/** A share as a percentage, or a dash when there is nothing to share out. */
export function percent(part: number | null | undefined, whole: number | null | undefined) {
  if (part == null || !whole || part > whole) return "—";
  const share = (part / whole) * 100;
  return `${share > 0 && share < 10 ? Number(share.toFixed(1)) : Math.round(share)}%`;
}

/**
 * The steps of one flow. Each shows how many people got there and what share of the step before
 * that is. The step that loses the most is marked.
 */
export function Funnel({
  title,
  steps,
  counts,
  note,
}: {
  title: string;
  steps: string[];
  counts: (number | null)[] | null;
  note?: string;
}) {
  const rows = steps.map((name, i) => {
    const value = counts?.[i] ?? null;
    const before = i ? (counts?.[i - 1] ?? null) : null;
    const lost = value !== null && before !== null ? Math.max(0, before - value) : 0;
    return { name, value, before, lost };
  });
  const [first, last] = [rows[0]?.value, rows.at(-1)?.value];
  const most = Math.max(...rows.map((r) => r.lost));
  const widest = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <Panel className="p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        <p className="shrink-0 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{percent(last, first)}</span> finish
        </p>
      </div>
      {!counts ? (
        <p className="mt-4 text-sm text-muted-foreground">
          These steps didn’t load. Check the PostHog settings on the server.
        </p>
      ) : !rows.some((r) => r.value) ? (
        <p className="mt-4 text-sm text-muted-foreground">Nobody has started this yet.</p>
      ) : (
        <ol className="mt-4 space-y-3 text-sm" aria-label={title}>
          {rows.map(({ name, value, before, lost }) => (
            <li key={name}>
              <div className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {lost > 0 && lost === most ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-destructive">
                    <TrendingDown className="size-3.5" aria-hidden="true" />
                    {lost.toLocaleString()} lost
                  </span>
                ) : null}
                <span className="w-12 shrink-0 text-right text-muted-foreground tabular-nums">
                  {before === null ? "" : percent(value, before)}
                </span>
                <span className="w-10 shrink-0 text-right font-medium tabular-nums">
                  {value?.toLocaleString() ?? "—"}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-r-full bg-primary/10">
                <div
                  className="h-full rounded-r-full bg-primary"
                  style={{ width: `${((value ?? 0) / widest) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      {note ? <p className="mt-4 text-sm text-muted-foreground">{note}</p> : null}
    </Panel>
  );
}

/** Who came back, by the week they joined. Darker means more of them did. */
export function Retention({ weeks }: { weeks: Overview["retention"] }) {
  const spans = weeks[0]?.returned.map((_, i) => (i ? `Week ${i}` : "Next day")) ?? [];
  const everyone = spans.map((_, i) => ({
    of: weeks.reduce((n, w) => n + (w.returned[i]?.of ?? 0), 0),
    back: weeks.reduce((n, w) => n + (w.returned[i]?.back ?? 0), 0),
  }));
  const cell = ({ of, back }: { of: number; back: number }, i: number) => (
    <td key={spans[i]} className="p-0.5">
      {of ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              className={`rounded-md py-2 text-center tabular-nums ${back / of >= 0.8 ? "text-on-brand" : ""}`}
              style={{
                backgroundColor: `color-mix(in oklab, var(--primary) ${6 + (back / of) * 94}%, transparent)`,
              }}
            >
              {percent(back, of)}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {back.toLocaleString()} of {of.toLocaleString()} came back
          </TooltipContent>
        </Tooltip>
      ) : (
        <div className="py-2 text-center text-muted-foreground">
          <span aria-hidden="true">·</span>
          <span className="sr-only">Too early</span>
        </div>
      )}
    </td>
  );
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-2xl text-sm" aria-label="Who came back">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="pb-2 font-normal">Joined in the week of</th>
            <th className="pb-2 text-right font-normal">People</th>
            {spans.map((name) => (
              <th key={name} className="pb-2 text-center font-normal">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold">
            <th scope="row" className="text-left font-semibold">
              Everyone
            </th>
            <td className="pr-1 text-right tabular-nums">
              {weeks.reduce((n, w) => n + w.people, 0).toLocaleString()}
            </td>
            {everyone.map(cell)}
          </tr>
          {weeks
            .filter((w) => w.people)
            .reverse()
            .map((w) => (
              <tr key={w.week}>
                <th scope="row" className="text-left font-normal">
                  {formatDay(w.week)}
                </th>
                <td className="pr-1 text-right tabular-nums">{w.people.toLocaleString()}</td>
                {w.returned.map(cell)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

/** Named amounts as bars, each a share of `whole`. */
export function Bars({
  rows,
  whole,
}: {
  rows: { name: string; value: number | null }[];
  whole: number;
}) {
  return (
    <ul className="space-y-4 text-sm">
      {rows.map(({ name, value }) => (
        <li key={name}>
          <div className="flex justify-between gap-4">
            <span className="truncate">{name}</span>
            <span className="font-medium tabular-nums">{value?.toLocaleString() ?? "—"}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-primary/15">
            <div
              className="h-full rounded-r-full bg-primary"
              style={{ width: `${whole ? ((value ?? 0) / whole) * 100 : 0}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const formatDay = (day: string) =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(day),
  );

const SERIES = {
  day1: { name: "Daily", one: "person", many: "people" },
  day7: { name: "Weekly", one: "person", many: "people" },
  day30: { name: "Monthly", one: "person", many: "people" },
  meetings: { name: "Meetings", one: "meeting", many: "meetings" },
} as const;
type Series = keyof typeof SERIES;

/** Active people or meetings, a column for each day. Screen readers get a table. */
export function Activity({ daily }: { daily: Overview["daily"] }) {
  const [series, setSeries] = useState<Series>("day1");
  const { name, one, many } = SERIES[series];
  const top = Math.max(1, ...daily.map((d) => d[series]));
  const amount = (n: number) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  return (
    <Panel className="flex flex-col p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{series === "meetings" ? "Meetings" : "Active people"}</h2>
        <Tabs value={series} onValueChange={(v) => setSeries(v as Series)}>
          <TabsList aria-label="What to show">
            {Object.entries(SERIES).map(([key, { name }]) => (
              <TabsTrigger key={key} value={key}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div aria-hidden="true" className="mt-4 flex flex-1 flex-col">
        <p className="border-b pb-1 text-xs text-muted-foreground tabular-nums">
          {top.toLocaleString()}
        </p>
        <div className="flex min-h-48 flex-1 items-end border-b">
          {daily.map((d) => (
            <Tooltip key={d.day}>
              <TooltipTrigger asChild>
                <div className="group flex h-full min-w-0 flex-1 items-end justify-center px-px">
                  <div
                    className="w-full max-w-6 rounded-t-sm bg-primary group-hover:opacity-75"
                    style={{ height: `${(d[series] / top) * 100}%` }}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <span className="font-semibold">{amount(d[series])}</span> · {formatDay(d.day)}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>{formatDay(daily[0]?.day ?? "")}</span>
          <span>Today</span>
        </p>
      </div>
      <table className="sr-only" aria-label="Activity each day">
        <caption>{name}</caption>
        <tbody>
          {daily.map((d) => (
            <tr key={d.day}>
              <th scope="row">{formatDay(d.day)}</th>
              <td>{d[series]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

const STEPS: Record<string, string> = {
  "step install": "installing the extension",
  "step connect": "connecting the extension",
  "step record": "recording the first meeting",
  "step use a computer": "on a phone",
  "step use chrome": "not using Chrome",
};
const PROBLEMS: Record<string, string> = {
  "sign-up failed": "Couldn’t sign up",
  "sign-in failed": "Couldn’t sign in",
  "connection failed": "Extension didn’t connect",
  "microphone blocked": "Microphone blocked",
  "recording refused": "Recording didn’t start",
  "upload failed": "Upload failed",
  "key rejected": "Key wasn’t saved",
};

/** What stopped people, in words. */
export function Stuck({ stuck }: { stuck: Overview["stuck"] }) {
  return (
    <Figure title="Where people get stuck">
      {!stuck ? (
        <p className="text-sm text-muted-foreground">
          This didn’t load. Check the PostHog settings on the server.
        </p>
      ) : stuck.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody got stuck in this period.</p>
      ) : (
        <Bars
          whole={Math.max(...stuck.map((s) => s.people))}
          rows={stuck.map(({ event, detail, people }) => ({
            name:
              event === "setup step slow"
                ? `Over a minute ${STEPS[detail ?? ""] ?? "on setup"}`
                : `${PROBLEMS[event] ?? event}${detail ? `: ${detail}` : ""}`,
            value: people,
          }))}
        />
      )}
    </Figure>
  );
}
