/** The date where the reader is, like 2026-12-29. */
function localDate(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    ...{ timeZone, year: "numeric", month: "numeric", day: "numeric" },
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** How far the zone's clocks are ahead of UTC at that moment, in ms. */
function offset(at: number, timeZone: string) {
  const whole = Math.floor(at / 1000) * 1000;
  const local = new Date(whole).toLocaleString("sv", { timeZone });
  return Date.parse(`${local.replace(" ", "T")}Z`) - whole;
}

/**
 * The last `count` days where the reader is, today last, each with the moment it started. Worked
 * out here because databases don't know every time zone name that browsers use.
 */
export function lastDays(count: number, timeZone: string, now = new Date()) {
  const today = localDate(now, timeZone);
  return Array.from({ length: count }, (_, i) => {
    const midnight = Date.UTC(today.year, today.month - 1, today.day - (count - 1 - i));
    // The first guess can be an hour out next to a clock change, so look again from there.
    const guess = midnight - offset(midnight, timeZone);
    return {
      day: new Date(midnight).toISOString().slice(0, 10),
      start: new Date(midnight - offset(guess, timeZone)),
    };
  });
}
