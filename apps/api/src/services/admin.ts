import { sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { env } from "../env.js";
import { queryAnalytics } from "../lib/analytics.js";
import { lastDays } from "../lib/local-days.js";

/** Accounts are named by id, because anyone could sign up with an unclaimed email address. */
export const isAdmin = (userId: string) => env().ADMIN_USER_IDS.includes(userId);

type Range = { days: number; timeZone: string };

/**
 * Totals for the whole product, never anything about one person or meeting. Accounts and meetings
 * come from our database; what only the website sees comes from PostHog.
 */
export async function getOverview({ days, timeZone }: Range) {
  // Whole days where the reader is, ending today, and the same number of days before that.
  const all = lastDays(2 * days, timeZone);
  const shown = all.slice(days);
  const startOf = (list: typeof all) => list[0]?.start ?? new Date();
  const start = sql`${startOf(shown).toISOString()}::timestamptz`;
  const before = sql`${startOf(all).toISOString()}::timestamptz`;
  const starts = sql.join(
    shown.map((d) => sql`${d.start.toISOString()}::timestamptz`),
    sql`, `,
  );

  const [totals, daily, newUsers] = await Promise.all([
    db().execute<Record<string, number | null>>(sql`
      select
        (select count(*) from "user" where created_at >= ${start})::int as accounts,
        (select count(*) from "user" where created_at >= ${before} and created_at < ${start})::int
          as accounts_before,
        count(*) filter (where m.started_at >= ${start})::int as meetings,
        count(*) filter (where m.started_at < ${start})::int as meetings_before,
        count(distinct m.user_id) filter (where m.started_at >= ${start})::int as active,
        count(distinct m.user_id) filter (where m.started_at < ${start})::int as active_before,
        count(*) filter (where m.started_at >= ${start} and m.status = 'ready')::int as ready,
        count(*) filter (where m.started_at >= ${start} and m.status = 'failed')::int as failed,
        (percentile_cont(0.5) within group (
          order by extract(epoch from n.created_at - r.uploaded_at)
        ) filter (where m.started_at >= ${start} and n.created_at > r.uploaded_at))::float8
          as notes_seconds
      from meetings m
      left join recordings r on r.meeting_id = m.id
      left join meeting_notes n on n.meeting_id = m.id
      where m.started_at >= ${before}
    `),
    db().execute<{ nth: number; meetings: number }>(sql`
      select width_bucket(started_at, array[${starts}]) as nth, count(*)::int as meetings
      from meetings where started_at >= ${start}
      group by nth
    `),
    db().execute<{ id: string; recorded: number; ready: number }>(sql`
      select u.id, count(m.id)::int as recorded,
        count(m.id) filter (where m.status = 'ready')::int as ready
      from "user" u left join meetings m on m.user_id = u.id
      where u.created_at >= ${start}
      group by u.id
    `),
  ]);

  const t = totals.rows[0] ?? {};
  const n = (key: string) => t[key] ?? 0;
  const website = await getWebsite(startOf(shown), startOf(all));
  const perDay = new Map(daily.rows.map((d) => [d.nth, d.meetings]));
  const opened = new Set(website?.openedNotes);
  const people = newUsers.rows;
  return {
    accounts: { now: n("accounts"), before: n("accounts_before") },
    active: { now: n("active"), before: n("active_before") },
    meetings: { now: n("meetings"), before: n("meetings_before") },
    ready: n("ready"),
    failed: n("failed"),
    notesSeconds: t.notes_seconds == null ? null : Math.round(t.notes_seconds),
    daily: shown.map(({ day }, i) => ({ day, meetings: perDay.get(i + 1) ?? 0 })),
    newAccounts: {
      total: people.length,
      recorded: people.filter((p) => p.recorded > 0).length,
      gotNotes: people.filter((p) => p.ready > 0).length,
      openedNotes: website ? people.filter((p) => opened.has(p.id)).length : null,
      recordedAgain: people.filter((p) => p.recorded > 1).length,
    },
    website: website && {
      visits: website.visits,
      installClicks: website.installClicks,
      sources: website.sources,
    },
  };
}

/** What PostHog counted since `start`, or null when it can't be read. */
async function getWebsite(start: Date, before: Date) {
  if (!env().POSTHOG_KEY) return null;
  const from = (date: Date) => `toUnixTimestamp(timestamp) >= ${date.getTime() / 1000}`;
  const since = from(start);
  try {
    const [[counts], sources, openers] = await Promise.all([
      queryAnalytics<[number, number, number]>(`
        select
          uniqIf(distinct_id, event = 'page viewed' and ${since}),
          uniqIf(distinct_id, event = 'page viewed' and not ${since}),
          uniqIf(distinct_id, event = 'install clicked' and ${since})
        from events
        where event in ('page viewed', 'install clicked')
          and ${from(before)}`),
      // Only a visitor's first page says where they came from.
      queryAnalytics<[string, number]>(`
        select coalesce(source, ''), count() as visits
        from (
          select distinct_id, max(properties.source) as source
          from events where event = 'page viewed' and ${since}
          group by distinct_id
        )
        group by source order by visits desc limit 8`),
      queryAnalytics<[string]>(`
        select distinct distinct_id from events
        where event = 'notes opened' and ${since} limit 50000`),
    ]);
    const [visits, visitsBefore, installClicks] = counts ?? [0, 0, 0];
    return {
      visits: { now: visits, before: visitsBefore },
      installClicks,
      sources: sources.map(([source, count]) => ({ source: source || null, visits: count })),
      openedNotes: openers.map(([id]) => id),
    };
  } catch (err) {
    console.warn("[analytics]", err instanceof Error ? err.message : err);
    return null;
  }
}
