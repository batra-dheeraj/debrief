import type { Stats } from "@debrief/api-client";
import { Link } from "@tanstack/react-router";
import { OWN_KEY_HASH } from "@/components/own-key-card";

/** The two numbers worth knowing: what's left to do, and how many minutes are left. */
export function StatsLine({ stats }: { stats: Stats }) {
  const { openActionItems: open, usedMs, limitMs, ownKeyEnd } = stats;
  const todos =
    open === 0 ? "Nothing left to do" : `${open} open ${open === 1 ? "to-do" : "to-dos"}`;
  return (
    <p className="text-sm text-muted-foreground">
      {todos}
      {limitMs == null ? null : (
        <>
          {" · "}
          <Minutes usedMs={usedMs} limitMs={limitMs} hasKey={!!ownKeyEnd} />
        </>
      )}
    </p>
  );
}

function Minutes({
  usedMs,
  limitMs,
  hasKey,
}: {
  usedMs: number;
  limitMs: number;
  hasKey: boolean;
}) {
  const limit = Math.round(limitMs / 60_000);
  if (usedMs < limitMs) return `${Math.ceil(usedMs / 60_000)} of ${limit} minutes used`;
  if (hasKey) return "Recording with your AssemblyAI key";
  return (
    <>
      All {limit} minutes used.{" "}
      <Link
        to="/settings"
        hash={OWN_KEY_HASH}
        className="font-medium text-foreground underline underline-offset-4"
      >
        Add your own key
      </Link>{" "}
      to keep recording.
    </>
  );
}
