import {
  listMeetingsInfiniteQueryKey,
  listOpenActionItemsOptions,
  listOpenActionItemsQueryKey,
  type OpenActionItemList,
  updateActionItemMutation,
} from "@debrief/api-client";
import { Button } from "@debrief/ui/components/button";
import { Checkbox } from "@debrief/ui/components/checkbox";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { clicks } from "@/lib/analytics";

const SHOWN = 8;

/** Everything still to do, from every meeting. A ticked item stays until the next load, for undo. */
export function OpenTodos() {
  const queryClient = useQueryClient();
  const queryKey = listOpenActionItemsQueryKey();
  const todos = useQuery(listOpenActionItemsOptions());
  const [all, setAll] = useState(false);

  const setDone = (meetingId: string, itemId: string, done: boolean) =>
    queryClient.setQueryData<OpenActionItemList>(queryKey, (old) =>
      old
        ? {
            items: old.items.map((x) =>
              x.meetingId === meetingId && x.id === itemId ? { ...x, done } : x,
            ),
          }
        : old,
    );
  const toggle = useMutation({
    ...updateActionItemMutation(),
    onMutate: async ({ path, body }) => {
      await queryClient.cancelQueries({ queryKey });
      setDone(path.id, path.itemId, body.done);
    },
    onError: (_err, { path, body }) => setDone(path.id, path.itemId, !body.done),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listMeetingsInfiniteQueryKey() }),
  });

  const items = todos.data?.items ?? [];
  const left = items.filter((x) => !x.done).length;
  return (
    <section className="rounded-panel bg-muted p-5" aria-labelledby="todos">
      <h2 id="todos" className="flex items-baseline justify-between text-lg font-semibold">
        To do
        {left ? (
          <span className="text-sm font-normal text-muted-foreground tabular-nums">{left}</span>
        ) : null}
      </h2>
      {todos.isPending ? (
        <div className="mt-4 space-y-4" role="status" aria-label="Loading to-dos">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : todos.isError ? (
        <div role="alert" className="mt-2 space-y-3 text-sm text-muted-foreground">
          <p>Your to-dos didn’t load.</p>
          <Button size="sm" variant="outline" onClick={() => todos.refetch()}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          All clear. When someone agrees to do something in a call, it shows up here.
        </p>
      ) : (
        <>
          <ul className="mt-3 space-y-4">
            {(all ? items : items.slice(0, SHOWN)).map((x) => {
              const id = `todo-${x.meetingId}-${x.id}`;
              return (
                <li key={id} className="flex items-start gap-3 text-sm">
                  <Checkbox
                    id={id}
                    checked={x.done}
                    className="mt-0.5 bg-background"
                    onCheckedChange={(v) =>
                      toggle.mutate({
                        path: { id: x.meetingId, itemId: x.id },
                        body: { done: v === true },
                      })
                    }
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor={id}
                      className={`block cursor-pointer ${x.done ? "text-muted-foreground line-through" : ""}`}
                    >
                      {x.text}
                    </label>
                    <p className="truncate text-muted-foreground">
                      {[x.owner, x.due ? `Due ${x.due}` : null].filter(Boolean).join(" · ")}
                      {x.owner || x.due ? " · " : null}
                      <Link
                        {...clicks("to-do meeting")}
                        to="/meetings/$meetingId"
                        params={{ meetingId: x.meetingId }}
                        className="hover:text-foreground hover:underline"
                      >
                        {x.meetingTitle}
                      </Link>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {!all && items.length > SHOWN ? (
            <Button
              {...clicks("all to-dos")}
              size="sm"
              variant="ghost"
              className="mt-3 -ml-3"
              onClick={() => setAll(true)}
            >
              Show all {items.length}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
