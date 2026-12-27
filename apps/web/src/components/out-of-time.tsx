import type { Stats } from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Link } from "@tanstack/react-router";
import { OWN_KEY_HASH } from "@/components/own-key-card";

/** Only for someone who can't record any more. Nobody else needs to know there is a limit. */
export function OutOfTime({ stats }: { stats: Stats }) {
  if (stats.limitMs == null || stats.usedMs < stats.limitMs || stats.ownKeyEnd) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted p-5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-medium">Keep recording with your own key</p>
        <p className="text-sm text-muted-foreground">
          You’ve used all your included recording time. Adding a key takes a minute.
        </p>
      </div>
      <Button asChild>
        <Link to="/settings" hash={OWN_KEY_HASH}>
          Add your own key
        </Link>
      </Button>
    </div>
  );
}
