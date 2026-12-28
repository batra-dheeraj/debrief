import type { Overview } from "@debrief/api-client";
import { Panel } from "@debrief/ui/components/panel";
import { Tooltip, TooltipContent, TooltipTrigger } from "@debrief/ui/components/tooltip";
import type { ReactNode } from "react";

export function Figure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className="p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </Panel>
  );
}

/** One headline number, and how it compares with the period before. */
export function Total({
  label,
  value,
  days,
}: {
  label: string;
  value: { now: number; before: number } | null;
  days: number;
}) {
  return (
    <Panel className="p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight">
        {value ? value.now.toLocaleString() : "—"}
      </dd>
      <dd className="mt-1 text-sm text-muted-foreground">
        {value ? `${value.before.toLocaleString()} in the ${days} days before` : "Not available"}
      </dd>
    </Panel>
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
const formatMeetings = (n: number) => `${n.toLocaleString()} ${n === 1 ? "meeting" : "meetings"}`;

/** A column for each day. The same numbers are in a table for screen readers. */
export function DailyMeetings({ daily }: { daily: Overview["daily"] }) {
  const most = Math.max(...daily.map((d) => d.meetings));
  const top = Math.max(most, 1);
  return (
    <>
      <div aria-hidden="true">
        <p className="border-b pb-1 text-xs text-muted-foreground tabular-nums">
          {top.toLocaleString()}
        </p>
        <div className="flex h-40 items-end border-b">
          {daily.map(({ day, meetings }) => (
            <Tooltip key={day}>
              <TooltipTrigger asChild>
                <div className="group flex h-full min-w-0 flex-1 items-end justify-center px-px">
                  <div
                    className="w-full max-w-6 rounded-t-sm bg-primary group-hover:opacity-75"
                    style={{ height: `${(meetings / top) * 100}%` }}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <span className="font-semibold">{formatMeetings(meetings)}</span> · {formatDay(day)}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>{formatDay(daily[0]?.day ?? "")}</span>
          <span>Today</span>
        </p>
      </div>
      <table className="sr-only">
        <caption>Meetings each day</caption>
        <tbody>
          {daily.map(({ day, meetings }) => (
            <tr key={day}>
              <th scope="row">{formatDay(day)}</th>
              <td>{meetings}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
