import { Button } from "@debrief/ui/components/button";

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted p-5"
    >
      <div>
        <p className="font-medium">Your {what} didn’t load</p>
        <p className="text-sm text-muted-foreground">
          Nothing is lost. Check your connection and try again.
        </p>
      </div>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
