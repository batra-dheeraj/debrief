import { sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { env } from "../env.js";
import { queryAnalytics } from "../lib/analytics.js";
import { lastDays } from "../lib/local-days.js";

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
          as notes_seconds,
        (select count(*) from assemblyai_keys)::int as saved_keys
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
  const people = newUsers.rows;
  /** How many of the new accounts did any of these, or null when PostHog can't say. */
  const newWho = (...events: string[]) => {
    const did = website?.whoDid(...events);
    return did ? people.filter((p) => did.has(p.id)).length : null;
  };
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
      // Connecting proves they have it, also for people from before we counted finding it.
      hasExtension: newWho("extension found", "extension connected"),
      connected: newWho("extension connected"),
      recorded: people.filter((p) => p.recorded > 0).length,
      gotNotes: people.filter((p) => p.ready > 0).length,
      openedNotes: newWho("notes opened"),
      recordedAgain: people.filter((p) => p.recorded > 1).length,
    },
    savedKeys: n("saved_keys"),
    website: website && {
      visits: website.visits,
      installClicks: website.installClicks,
      keySteps: website.keySteps,
      sources: website.sources,
    },
  };
}

/** What PostHog counted since `start`, or null when it can't be read. */
async function getWebsite(start: Date, before: Date) {
  if (!env().POSTHOG_KEY) return null;
  const from = (date: Date) => `toUnixTimestamp(timestamp) >= ${date.getTime() / 1000}`;
  const since = from(start);
  // Only the website itself. Dashboard pages are counted too, but opening one isn't a visit.
  const visit =
    "(event = 'page viewed' and properties.page in ('/', '/signup', '/login', '/help', '/privacy'))";
  try {
    const [[counts], sources, steps, [keys]] = await Promise.all([
      queryAnalytics<[number, number, number]>(`
        select
          uniqIf(distinct_id, ${visit} and ${since}),
          uniqIf(distinct_id, ${visit} and not ${since}),
          uniqIf(distinct_id, event = 'install clicked' and ${since})
        from events
        where event in ('page viewed', 'install clicked')
          and ${from(before)}`),
      // Only a visitor's first page says where they came from.
      queryAnalytics<[string, number]>(`
        select coalesce(source, ''), count() as visits
        from (
          select distinct_id, max(properties.source) as source
          from events where ${visit} and ${since}
          group by distinct_id
        )
        group by source order by visits desc limit 8`),
      queryAnalytics<[string, string]>(`
        select distinct distinct_id, event from events
        where event in ('extension found', 'extension connected', 'notes opened')
          and ${since} limit 50000`),
      queryAnalytics<[number, number, number, number]>(`
        select
          uniqIf(distinct_id, event = 'key offer seen'),
          uniqIf(distinct_id, event = 'key offer clicked'),
          uniqIf(distinct_id, event = 'AssemblyAI opened'),
          uniqIf(distinct_id, event = 'key saved')
        from events
        where event in ('key offer seen', 'key offer clicked', 'AssemblyAI opened', 'key saved')
          and ${since}`),
    ]);
    const [visits, visitsBefore, installClicks] = counts ?? [0, 0, 0];
    const [offerSeen, offerClicked, assemblyaiOpened, saved] = keys ?? [0, 0, 0, 0];
    return {
      keySteps: { offerSeen, offerClicked, assemblyaiOpened, saved },
      visits: { now: visits, before: visitsBefore },
      installClicks,
      sources: sources.map(([source, count]) => ({ source: source || null, visits: count })),
      whoDid: (...events: string[]) =>
        new Set(steps.filter(([, event]) => events.includes(event)).map(([id]) => id)),
    };
  } catch (err) {
    console.warn("[analytics]", err instanceof Error ? err.message : err);
    return null;
  }
}
