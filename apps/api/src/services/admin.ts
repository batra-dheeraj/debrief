import { sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { env } from "../env.js";
import { queryAnalytics } from "../lib/analytics.js";
import { lastDays } from "../lib/local-days.js";

type Range = { days: number; timeZone: string };
type Days = ReturnType<typeof lastDays>;

/** Whoever runs Debrief isn't one of its users, so their account is in no number. */
const isUser = () => {
  const own = env().ADMIN_USER_IDS;
  if (!own.length) return sql`true`;
  return sql`u.id not in (${sql.join(
    own.map((id) => sql`${id}`),
    sql`, `,
  )})`;
};
/** Midnight in India on 1 January 2027. Visits before that were our own testing. */
const VISITS_FROM = Date.parse("2026-12-31T18:30:00Z") / 1000;

const COHORTS = 8;
/** Things people do with their notes after opening them. */
const USED_NOTES = [
  ...["to-do ticked", "notes exported", "audio played", "speaker named", "meeting renamed"],
  ...["searched", "clicked copy notes"],
];
const PUBLIC_PAGES = ["/", "/signup", "/login", "/help", "/privacy"].map((p) => `page ${p}`);

/**
 * Totals for the whole product, never anything about one person or meeting. Accounts and meetings
 * come from our database; what only the website and extension see comes from PostHog.
 * The admin's own account is left out.
 */
export async function getOverview({ days, timeZone }: Range) {
  // Whole days where the reader is, ending today. Far enough back for every number below: a month
  // before the first day shown, two months to compare, and all the weeks people signed up in.
  const all = lastDays(Math.max(2 * days, days + 30, 60, 7 * COHORTS), timeZone);
  const today = all.length - 1;
  const first = all.length - days;
  const shown = all.slice(first);
  const startOf = (list: Days) => list[0]?.start ?? new Date();
  const start = sql`${startOf(shown).toISOString()}::timestamptz`;
  const nth = (column: ReturnType<typeof sql>) =>
    sql`width_bucket(${column}, array[${sql.join(
      all.map((d) => sql`${d.start.toISOString()}::timestamptz`),
      sql`, `,
    )}]) - 1`;

  const [totals, people, recorded, analytics] = await Promise.all([
    db().execute<Record<string, number | null>>(sql`
      select
        count(*)::int as started,
        count(r.uploaded_at)::int as uploaded,
        count(*) filter (where r.uploaded_at is not null and t.completed_at is not null)::int
          as transcribed,
        count(*) filter (
          where r.uploaded_at is not null and t.completed_at is not null and m.status = 'ready'
        )::int as finished,
        count(*) filter (where m.status = 'ready')::int as ready,
        count(*) filter (where m.status = 'failed')::int as failed,
        (percentile_cont(0.5) within group (
          order by extract(epoch from n.created_at - r.uploaded_at)
        ) filter (where n.created_at > r.uploaded_at))::float8 as notes_seconds,
        (select count(*) from assemblyai_keys k join "user" u on u.id = k.user_id where ${isUser()})
          ::int as saved_keys
      from meetings m
      join "user" u on u.id = m.user_id and ${isUser()}
      left join recordings r on r.meeting_id = m.id
      left join transcripts t on t.meeting_id = m.id
      left join meeting_notes n on n.meeting_id = m.id
      where m.started_at >= ${start}
    `),
    db().execute<{ id: string; joined: number }>(sql`
      select u.id, ${nth(sql`u.created_at`)} as joined from "user" u where ${isUser()}
    `),
    // A row for each person and day they recorded on.
    db().execute<{ id: string; day: number; meetings: number; ready: number }>(sql`
      select m.user_id as id, ${nth(sql`m.started_at`)} as day, count(*)::int as meetings,
        count(*) filter (where m.status = 'ready')::int as ready
      from meetings m join "user" u on u.id = m.user_id and ${isUser()}
      where m.started_at >= ${startOf(all).toISOString()}::timestamptz
      group by 1, 2
    `),
    getAnalytics(all, startOf(shown)),
  ]);

  const t = totals.rows[0] ?? {};
  const n = (key: string) => t[key] ?? 0;
  const joined = new Map(people.rows.map((p) => [p.id, p.joined]));
  const own = new Set(env().ADMIN_USER_IDS);

  /** Who did something on each day. */
  const activeOn = all.map(() => new Set<string>());
  for (const { id, day } of recorded.rows) activeOn[day]?.add(id);
  for (const [id, daysActive] of analytics?.active ?? []) {
    if (joined.has(id)) for (const day of daysActive) activeOn[day]?.add(id);
  }
  /** How many different people were active in the `length` days ending on `day`. */
  const active = (day: number, length: number) =>
    new Set(activeOn.slice(Math.max(0, day - length + 1), day + 1).flatMap((ids) => [...ids])).size;
  const compared = (length: number) => ({
    now: active(today, length),
    before: active(today - length, length),
  });

  /** How far through a flow people got. Each step counts only those who also did all the others. */
  const passed = (ids: string[], steps: ((id: string) => boolean)[]) => {
    let left = ids;
    return steps.map((step) => {
      left = left.filter(step);
      return left.length;
    });
  };
  const did =
    (...events: string[]) =>
    (id: string) =>
      events.some((event) => analytics?.did.get(id)?.has(event));
  const sum = (key: "meetings" | "ready") => {
    const total = new Map<string, number>();
    for (const r of recorded.rows) {
      if (r.day >= first) total.set(r.id, (total.get(r.id) ?? 0) + r[key]);
    }
    return (id: string) => total.get(id) ?? 0;
  };
  const [meetings, ready] = [sum("meetings"), sum("ready")];
  const hasRecorded = (id: string) => meetings(id) > 0;
  const hasNotes = (id: string) => ready(id) > 0;
  const recordedAgain = (id: string) => meetings(id) > 1;

  const users = [...joined.keys()];
  const newUsers = users.filter((id) => (joined.get(id) ?? 0) >= first);
  // People who are signed in already have an account, so they aren't visits to win over.
  const visitors = [...(analytics?.did.keys() ?? [])].filter(
    (id) =>
      !joined.has(id) &&
      !own.has(id) &&
      (analytics?.lastSeen.get(id) ?? 0) >= VISITS_FROM &&
      did(...PUBLIC_PAGES)(id),
  );
  const sources = new Map<string | null, number>();
  for (const id of visitors) {
    const source = analytics?.sources.get(id) || null;
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }
  const perDay = (day: number) =>
    recorded.rows.reduce((total, r) => (r.day === day ? total + r.meetings : total), 0);

  return {
    active: { day: compared(1), week: compared(7), month: compared(30) },
    accounts: {
      now: newUsers.length,
      before: users.filter((id) => {
        const day = joined.get(id) ?? -1;
        return day >= first - days && day < first;
      }).length,
    },
    daily: shown.map(({ day }, i) => ({
      day,
      day1: active(first + i, 1),
      day7: active(first + i, 7),
      day30: active(first + i, 30),
      meetings: perDay(first + i),
    })),
    funnels: {
      overall: [
        analytics && visitors.length,
        newUsers.length,
        ...passed(newUsers, [hasRecorded, hasNotes]),
      ],
      recording: [n("started"), n("uploaded"), n("transcribed"), n("finished")],
      website: analytics && [
        visitors.length,
        ...passed(visitors, [did("page /signup"), did("sign-up started")]),
        newUsers.length,
      ],
      setup:
        analytics &&
        passed(users, [
          did("setup opened"),
          // Connecting proves they have it.
          did("extension found", "extension connected"),
          did("extension connected"),
          hasRecorded,
          hasNotes,
        ]),
      notes:
        analytics &&
        passed(users, [hasNotes, did("notes opened"), did(...USED_NOTES), recordedAgain]),
      key:
        analytics &&
        passed(users, [
          ...[did("key offer seen"), did("key offer clicked"), did("key steps seen")],
          ...[did("AssemblyAI opened"), did("key saved")],
        ]),
    },
    retention: getRetention(joined, activeOn, all),
    stuck:
      analytics?.stuck
        .map(({ ids, ...problem }) => ({
          ...problem,
          people: ids.filter((id) => !own.has(id)).length,
        }))
        .filter((problem) => problem.people)
        .sort((a, b) => b.people - a.people)
        .slice(0, 8) ?? null,
    savedKeys: n("saved_keys"),
    ready: n("ready"),
    failed: n("failed"),
    notesSeconds: t.notes_seconds == null ? null : Math.round(t.notes_seconds),
    website: analytics && {
      visits: visitors.length,
      installClicks: visitors.concat(users).filter(did("install clicked")).length,
      sources: [...sources]
        .map(([source, visits]) => ({ source, visits }))
        .sort((a, b) => b.visits - a.visits)
        .slice(0, 6),
    },
  };
}

/**
 * Everyone with an account, newest first, and how far they got. Names and emails only: nothing from
 * their meetings. Emails stay in our own database and never go to PostHog.
 */
export async function getPeople() {
  const { rows } = await db().execute<{
    id: string;
    name: string;
    email: string;
    joined: Date | string;
    recorded: number;
    ready: number;
    last: Date | string | null;
    key: boolean;
  }>(sql`
    select u.id, u.name, u.email, u.created_at as joined, count(m.id)::int as recorded,
      count(m.id) filter (where m.status = 'ready')::int as ready, max(m.started_at) as last,
      exists (select 1 from assemblyai_keys k where k.user_id = u.id) as key
    from "user" u left join meetings m on m.user_id = u.id
    group by u.id order by u.created_at desc, u.id
  `);
  return rows.map(({ id, name, email, joined, recorded, ready, last, key }) => ({
    ...{ id, name, email, recorded, ready },
    joinedAt: new Date(joined).toISOString(),
    lastRecordedAt: last && new Date(last).toISOString(),
    ownKey: key,
    isAdmin: env().ADMIN_USER_IDS.includes(id),
  }));
}

/**
 * For the people who joined in each of the last weeks, how many were active again: the next day,
 * then in each later week. Only people for whom that time has fully passed are counted.
 */
function getRetention(joined: Map<string, number>, activeOn: Set<string>[], all: Days) {
  const spans = [[1, 1], ...Array.from({ length: COHORTS - 1 }, (_, i) => [7 * i + 7, 7 * i + 13])];
  return Array.from({ length: COHORTS }, (_, i) => {
    const from = all.length - 7 * (COHORTS - i);
    const people = [...joined].filter(([, day]) => day >= from && day < from + 7);
    return {
      week: all[from]?.day ?? "",
      people: people.length,
      returned: spans.map(([start = 0, end = 0]) => {
        // Today isn't over, so it can't be the last day of anyone's time.
        const due = people.filter(([, day]) => day + end < all.length - 1);
        const back = due.filter(([id, day]) =>
          activeOn.slice(day + start, day + end + 1).some((ids) => ids.has(id)),
        );
        return { of: due.length, back: back.length };
      }),
    };
  });
}

/** What PostHog counted, or null when it can't be read. */
async function getAnalytics(all: Days, shownFrom: Date) {
  if (!env().POSTHOG_KEY) return null;
  const seconds = (date: Date) => date.getTime() / 1000;
  const since = `toUnixTimestamp(timestamp) >= ${seconds(shownFrom)}`;
  const starts = all.map((d) => seconds(d.start));
  const at = "toUnixTimestamp(timestamp)";
  try {
    const [did, active, stuck] = await Promise.all([
      queryAnalytics<[string, string[], string | null, number]>(`
        select distinct_id,
          groupUniqArray(multiIf(
            event = 'page viewed', concat('page ', coalesce(toString(properties.page), '')),
            event = 'clicked', concat('clicked ', coalesce(toString(properties.name), '')),
            event)) as did,
          max(toString(properties.source)) as source,
          max(${at}) as last_seen
        from events
        where ${since} and not startsWith(event, '$')
          and (event != 'clicked' or properties.name = 'copy notes')
        group by distinct_id limit 50000`),
      // Not what Debrief does by itself, which can happen long after someone has left.
      queryAnalytics<[string, number[]]>(`
        select distinct_id,
          groupUniqArray(arrayCount(s -> s <= ${at}, [${starts.join(", ")}]) - 1) as days
        from events
        where ${at} >= ${starts[0]} and not startsWith(event, '$')
          and event not in ('transcript ready', 'notes ready', 'meeting failed')
        group by distinct_id limit 50000`),
      queryAnalytics<[string, string | null, string[]]>(`
        select event, coalesce(toString(properties.reason), toString(properties.name), '') as detail,
          groupUniqArray(distinct_id) as ids
        from events
        where ${since} and event in ('sign-up failed', 'sign-in failed', 'setup step slow',
          'connection failed', 'microphone blocked', 'recording refused', 'upload failed',
          'key rejected')
        group by event, detail limit 200`),
    ]);
    return {
      did: new Map(did.map(([id, events]) => [id, new Set(events)])),
      sources: new Map(did.map(([id, , source]) => [id, source])),
      lastSeen: new Map(did.map(([id, , , lastSeen]) => [id, lastSeen])),
      active,
      stuck: stuck.map(([event, detail, ids]) => ({ event, detail: detail || null, ids })),
    };
  } catch (err) {
    console.warn("[analytics]", err instanceof Error ? err.message : err);
    return null;
  }
}
