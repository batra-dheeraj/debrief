import {
  errorMessage,
  getStatsOptions,
  getStatsQueryKey,
  removeAssemblyaiKeyMutation,
  saveAssemblyaiKeyMutation,
} from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Field, FieldError, FieldLabel } from "@debrief/ui/components/field";
import { Input } from "@debrief/ui/components/input";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { track, trackOnce } from "@/lib/analytics";
import { SettingsSection } from "./settings-section";

/** Where links to this card point, as in /settings#assemblyai-key. */
export const OWN_KEY_HASH = "assemblyai-key";

/** AssemblyAI gave new accounts $50 in December 2026, about 215 hours at $0.23 an hour. */
function KeySteps() {
  useEffect(() => trackOnce("key steps seen"), []);
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm">
      <li>
        <a
          href="https://www.assemblyai.com/dashboard/home"
          target="_blank"
          rel="noreferrer"
          onClick={() => void track("AssemblyAI opened")}
          className="inline-flex items-center gap-1 underline underline-offset-4"
        >
          Open the AssemblyAI dashboard <ExternalLink className="size-3.5" />
        </a>{" "}
        and sign up, or sign in. It’s free to start: new accounts get credit for about 200 hours of
        recordings.
      </li>
      <li>Find your API key on the dashboard’s home page or under API Keys, and copy it.</li>
      <li>Paste it below and press Save key. We check that it works first.</li>
    </ol>
  );
}

/** Lets someone go on recording with their own AssemblyAI account once Debrief's minutes run out. */
export function OwnKeyCard() {
  const queryClient = useQueryClient();
  const stats = useQuery(getStatsOptions());
  const refresh = () => queryClient.invalidateQueries({ queryKey: getStatsQueryKey() });
  const save = useMutation({
    ...saveAssemblyaiKeyMutation(),
    meta: { inlineError: true },
    onSuccess: () => {
      toast.success("Key saved");
      return refresh();
    },
  });
  const remove = useMutation({
    ...removeAssemblyaiKeyMutation(),
    onSuccess: () => {
      toast.success("Key removed");
      return refresh();
    },
  });

  return (
    <SettingsSection
      id={OWN_KEY_HASH}
      title="Your AssemblyAI key"
      description="AssemblyAI turns your recordings into text. Add your own key to keep recording if your included time runs out."
    >
      <div className="space-y-4">
        {stats.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : stats.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <p>Your key settings didn’t load.</p>
            <Button variant="outline" onClick={() => stats.refetch()}>
              Try again
            </Button>
          </div>
        ) : stats.data.ownKeyEnd ? (
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <p>
              Saved key ending in <span className="font-mono">{stats.data.ownKeyEnd}</span>
            </p>
            <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate({})}>
              Remove key
            </Button>
          </div>
        ) : (
          <>
            <KeySteps />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const key = String(new FormData(e.currentTarget).get("key")).trim();
                if (key) save.mutate({ body: { key } });
              }}
            >
              <Field data-invalid={save.isError}>
                <FieldLabel htmlFor="own-key">API key</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="own-key"
                    name="key"
                    type="password"
                    autoComplete="off"
                    maxLength={200}
                    required
                    aria-invalid={save.isError}
                  />
                  <Button type="submit" disabled={save.isPending}>
                    {save.isPending ? "Checking…" : "Save key"}
                  </Button>
                </div>
                {save.isError ? <FieldError>{errorMessage(save.error)}</FieldError> : null}
              </Field>
            </form>
          </>
        )}
        <p className="text-sm text-muted-foreground">
          We store your key encrypted and use it only for your meetings. Recordings made with it go
          to your own AssemblyAI account, which may charge you and follows your data settings there.
        </p>
      </div>
    </SettingsSection>
  );
}
