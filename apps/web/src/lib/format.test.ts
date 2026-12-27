import { expect, it } from "vitest";
import { groupByDay } from "./format";

it("meetings are grouped by calendar day, not by hours passed", () => {
  const now = new Date(2026, 11, 27, 0, 30);
  const at = (...d: [number, number, number, number]) => ({
    startedAt: new Date(...d).toISOString(),
  });
  const groups = groupByDay(
    [
      at(2026, 11, 27, 0),
      at(2026, 11, 26, 23),
      at(2026, 11, 20, 9),
      at(2026, 10, 3, 9),
      at(2026, 10, 1, 9),
    ],
    now,
  );
  expect(groups.map((g) => g.items.length)).toEqual([1, 1, 1, 2]);
  expect(groups.slice(0, 3).map((g) => g.label)).toEqual(["Today", "Yesterday", "Last 7 days"]);
});
