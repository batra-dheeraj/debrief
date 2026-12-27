import { Button } from "@debrief/ui/components/button";
import { Logo } from "@debrief/ui/components/logo";

/** Shown when a page breaks or part of it didn't download. Only a reload fetches it afresh. */
export function PageError() {
  return (
    <div
      role="alert"
      className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <Logo />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">This page didn’t load</h1>
        <p className="text-muted-foreground">Check your connection and try again.</p>
      </div>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </div>
  );
}
