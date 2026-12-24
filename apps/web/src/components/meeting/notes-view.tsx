import {
  getMeetingQueryKey,
  getNotesQueryKey,
  getStatsQueryKey,
  type NotesResponse,
  updateActionItemMutation,
} from "@dictai/api-client";
import { Badge } from "@dictai/ui/components/badge";
import { Button } from "@dictai/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@dictai/ui/components/card";
import { Checkbox } from "@dictai/ui/components/checkbox";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleHelp, Gavel, Lightbulb, ListChecks, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { errorMessage, formatTimestamp } from "@/lib/format";

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function NotesView({
  meetingId,
  data,
  onSeek,
  onRegenerate,
  regenerating,
}: {
  meetingId: string;
  data: NotesResponse;
  onSeek: (ms: number) => void;
  onRegenerate: () => void;
  regenerating: boolean;
}) {
  const { notes } = data;
  const nothingAgreed = notes.actionItems.length === 0 && notes.decisions.length === 0;
  const queryClient = useQueryClient();
  const notesKey = getNotesQueryKey({ path: { id: meetingId } });

  const toggle = useMutation({
    ...updateActionItemMutation(),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: notesKey });
      const prev = queryClient.getQueryData<NotesResponse>(notesKey);
      queryClient.setQueryData<NotesResponse>(notesKey, (old) =>
        old
          ? {
              ...old,
              notes: {
                ...old.notes,
                actionItems: old.notes.actionItems.map((a) =>
                  a.id === vars.path.itemId ? { ...a, done: vars.body.done } : a,
                ),
              },
            }
          : old,
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(notesKey, ctx.prev);
      toast.error(errorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: getMeetingQueryKey({ path: { id: meetingId } }) });
      queryClient.invalidateQueries({ queryKey: getStatsQueryKey() });
    },
  });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-base">Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-medium">{notes.tldr}</p>
            {notes.summary.split(/\n{2,}/).map((p) => (
              <p key={p.slice(0, 40)} className="text-muted-foreground leading-relaxed">
                {p}
              </p>
            ))}
          </CardContent>
        </Card>

        {notes.topics.length > 0 ? (
          <Section icon={null} title="Topics">
            <ol className="space-y-4">
              {notes.topics.map((t) => (
                <li key={`${t.startMs}-${t.title}`} className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => onSeek(t.startMs)}
                    className="h-fit shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-xs tabular-nums hover:bg-accent"
                  >
                    {formatTimestamp(t.startMs)}
                  </button>
                  <div>
                    <div className="font-medium">{t.title}</div>
                    <p className="text-sm text-muted-foreground">{t.summary}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        ) : null}

        {notes.keyPoints.length > 0 ? (
          <Section icon={<Lightbulb className="size-4" />} title="Key points">
            <ul className="list-disc space-y-1.5 pl-5">
              {notes.keyPoints.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>

      <div className="flex flex-col gap-4">
        {nothingAgreed ? (
          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-base">No decisions or to-dos found</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                Debrief lists these when someone says them out loud, like “Let’s launch on Monday”
                or “I’ll send it by Friday”.
              </p>
              <p>If you did agree something, check it’s in the transcript, then try again.</p>
              <Button variant="outline" size="sm" disabled={regenerating} onClick={onRegenerate}>
                <RefreshCw /> {regenerating ? "Starting…" : "Write the notes again"}
              </Button>
            </CardContent>
          </Card>
        ) : null}
        {nothingAgreed ? null : (
          <>
            <Section icon={<ListChecks className="size-4" />} title="Action items">
              {notes.actionItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">No action items were mentioned.</p>
              ) : (
                <ul className="space-y-3">
                  {notes.actionItems.map((a) => (
                    <li key={a.id} className="flex items-start gap-2">
                      <Checkbox
                        id={a.id}
                        checked={a.done}
                        className="mt-0.5"
                        onCheckedChange={(v) =>
                          toggle.mutate({
                            path: { id: meetingId, itemId: a.id },
                            body: { done: v === true },
                          })
                        }
                      />
                      <label htmlFor={a.id} className="grid gap-1 text-sm">
                        <span className={a.done ? "text-muted-foreground line-through" : ""}>
                          {a.text}
                        </span>
                        {a.owner || a.due ? (
                          <span className="flex flex-wrap gap-1">
                            {a.owner ? <Badge variant="secondary">{a.owner}</Badge> : null}
                            {a.due ? <Badge variant="outline">Due {a.due}</Badge> : null}
                          </span>
                        ) : null}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section icon={<Gavel className="size-4" />} title="Decisions">
              {notes.decisions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No decisions were recorded.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {notes.decisions.map((d) => (
                    <li key={d.text}>
                      {d.text}
                      {d.speaker ? (
                        <span className="text-muted-foreground"> ({d.speaker})</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </>
        )}

        {notes.openQuestions.length > 0 ? (
          <Section icon={<CircleHelp className="size-4" />} title="Open questions">
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              {notes.openQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </Section>
        ) : null}
        <p className="px-1 text-xs text-muted-foreground">
          Generated by {data.model}
          {data.model.startsWith("claude") ? "" : " via AssemblyAI LLM Gateway"}
        </p>
      </div>
    </div>
  );
}
