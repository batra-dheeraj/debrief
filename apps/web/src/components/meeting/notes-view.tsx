import {
  getMeetingQueryKey,
  getNotesQueryKey,
  getStatsQueryKey,
  listOpenActionItemsQueryKey,
  type NotesResponse,
  updateActionItemMutation,
} from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Checkbox } from "@debrief/ui/components/checkbox";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { clicks } from "@/lib/analytics";
import { formatTimestamp } from "@/lib/format";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 leading-relaxed marker:text-muted-foreground">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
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
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(notesKey, ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: getMeetingQueryKey({ path: { id: meetingId } }) });
      queryClient.invalidateQueries({ queryKey: getStatsQueryKey() });
      queryClient.invalidateQueries({ queryKey: listOpenActionItemsQueryKey() });
    },
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
      <div className="space-y-3">
        <p className="text-lg leading-relaxed font-medium text-pretty">{notes.tldr}</p>
        {notes.summary.split(/\n{2,}/).map((p) => (
          <p key={p.slice(0, 40)} className="leading-relaxed text-pretty text-muted-foreground">
            {p}
          </p>
        ))}
      </div>

      {/* Beside the notes on a wide screen, straight after the summary on a phone. */}
      <aside className="space-y-8 self-start rounded-panel bg-muted p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {nothingAgreed ? (
          <div className="space-y-3 text-sm text-muted-foreground">
            <h2 className="font-medium text-foreground">No decisions or to-dos found</h2>
            <p>
              Debrief lists these when someone says them out loud, like “Let’s launch on Monday” or
              “I’ll send it by Friday”. If you did agree something, check it’s in the transcript,
              then try again.
            </p>
            <Button
              {...clicks("write notes again")}
              variant="outline"
              size="sm"
              disabled={regenerating}
              onClick={onRegenerate}
            >
              <RefreshCw /> {regenerating ? "Starting…" : "Write the notes again"}
            </Button>
          </div>
        ) : null}

        {notes.actionItems.length > 0 ? (
          <Section title="To do">
            <ul className="-mx-3">
              {notes.actionItems.map((a) => (
                <li key={a.id}>
                  <label
                    htmlFor={a.id}
                    className="flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-accent"
                  >
                    <Checkbox
                      id={a.id}
                      checked={a.done}
                      className="mt-1 bg-background"
                      onCheckedChange={(v) =>
                        toggle.mutate({
                          path: { id: meetingId, itemId: a.id },
                          body: { done: v === true },
                        })
                      }
                    />
                    <span className="min-w-0">
                      <span className={a.done ? "text-muted-foreground line-through" : ""}>
                        {a.text}
                      </span>
                      {a.owner || a.due ? (
                        <span className="block text-sm text-muted-foreground">
                          {[a.owner, a.due ? `Due ${a.due}` : null].filter(Boolean).join(" · ")}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {notes.decisions.length > 0 ? (
          <Section title="Decided">
            <List
              items={notes.decisions.map((d) => (d.speaker ? `${d.text} (${d.speaker})` : d.text))}
            />
          </Section>
        ) : null}

        {notes.openQuestions.length > 0 ? (
          <Section title="Still open">
            <List items={notes.openQuestions} />
          </Section>
        ) : null}
      </aside>

      <div className="space-y-10">
        {notes.keyPoints.length > 0 ? (
          <Section title="Key points">
            <List items={notes.keyPoints} />
          </Section>
        ) : null}

        {notes.topics.length > 0 ? (
          <Section title="Topics">
            <ul className="-mx-3">
              {notes.topics.map((t) => (
                <li key={`${t.startMs}-${t.title}`}>
                  <button
                    {...clicks("topic")}
                    type="button"
                    onClick={() => onSeek(t.startMs)}
                    className="flex w-full gap-4 rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <span className="w-12 shrink-0 text-sm leading-6 text-muted-foreground tabular-nums">
                      {formatTimestamp(t.startMs)}
                    </span>
                    <span>
                      <span className="block font-medium">{t.title}</span>
                      <span className="block text-sm text-muted-foreground">{t.summary}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Written by AI ({data.model}), so check anything important.
        </p>
      </div>
    </div>
  );
}
