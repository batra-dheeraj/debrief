import {
  deletePerson,
  getOverviewQueryKey,
  getPeopleOptions,
  getPeopleQueryKey,
  type Person,
} from "@debrief/api-client";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@debrief/ui/components/alert-dialog";
import { Button } from "@debrief/ui/components/button";
import { Checkbox } from "@debrief/ui/components/checkbox";
import { Input } from "@debrief/ui/components/input";
import { Skeleton } from "@debrief/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@debrief/ui/components/table";
import { Tabs, TabsList, TabsTrigger } from "@debrief/ui/components/tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AdminPage, requireAdmin } from "@/components/admin/admin-page";
import { LoadError } from "@/components/load-error";
import { PageTitle } from "@/components/page";

/** Everyone who has signed up, to write to or delete. Nothing from their meetings. */
export const Route = createFileRoute("/admin/people")({
  beforeLoad: requireAdmin,
  component: People,
});

const GROUPS = {
  all: { name: "Everyone", has: () => true },
  waiting: { name: "Never recorded", has: (p: Person) => p.recorded === 0 },
  "no-key": { name: "No key", has: (p: Person) => !p.ownKey },
} as const;
type Group = keyof typeof GROUPS;

const day = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso));

/** Asks first, naming every account, because this can't be undone. */
function DeletePeople({ people, onDone }: { people: Person[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const accounts = `${people.length.toLocaleString()} ${people.length === 1 ? "account" : "accounts"}`;
  const remove = useMutation({
    mutationFn: async () => {
      // One at a time, so if one fails, the ones before it are done and the rest are untouched.
      for (const { id } of people) await deletePerson({ path: { id }, throwOnError: true });
    },
    onSuccess: () => {
      setOpen(false);
      toast.success(`Deleted ${accounts}`);
      onDone();
    },
    onSettled: () => {
      queryClient.removeQueries({ queryKey: [{ _id: getOverviewQueryKey()[0]._id }] });
      return queryClient.invalidateQueries({ queryKey: getPeopleQueryKey() });
    },
  });
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="destructive">
          <Trash2 /> Delete {accounts}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {accounts}?</AlertDialogTitle>
          <AlertDialogDescription>
            Their recordings, transcripts and notes are deleted too. This can’t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="max-h-48 space-y-1 overflow-y-auto text-sm" aria-label="To be deleted">
          {people.map((p) => (
            <li key={p.id} className="truncate">
              {p.email}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? "Deleting…" : `Delete ${accounts}`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function People() {
  const { email } = Route.useRouteContext();
  const people = useQuery(getPeopleOptions());
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group>("all");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const words = q.trim().toLowerCase();
  const all = people.data?.items ?? [];
  const shown = all.filter(
    (p) => GROUPS[group].has(p) && `${p.name} ${p.email}`.toLowerCase().includes(words),
  );
  // Only what is on screen, so nobody hidden by a search is ever deleted.
  const removable = shown.filter((p) => !p.isAdmin);
  const toDelete = removable.filter((p) => picked.has(p.id));
  const pick = (people: Person[], on: boolean) =>
    setPicked((before) => {
      const after = new Set(before);
      for (const { id } of people) on ? after.add(id) : after.delete(id);
      return after;
    });
  const emails = `${shown.length.toLocaleString()} ${shown.length === 1 ? "email" : "emails"}`;
  return (
    <AdminPage email={email}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>People</PageTitle>
        <div className="flex flex-wrap gap-2">
          {toDelete.length ? (
            <DeletePeople people={toDelete} onDone={() => setPicked(new Set())} />
          ) : null}
          <Button
            size="sm"
            disabled={shown.length === 0}
            onClick={() =>
              navigator.clipboard.writeText(shown.map((p) => p.email).join(", ")).then(
                () => toast.success(`Copied ${emails}`),
                () => toast.error("Couldn’t copy. Please try again."),
              )
            }
          >
            <Copy /> Copy {emails}
          </Button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search people"
            placeholder="Search names and emails"
            className="h-10 rounded-full border-transparent bg-muted pl-10 shadow-none"
          />
        </div>
        <Tabs value={group} onValueChange={(v) => setGroup(v as Group)}>
          <TabsList aria-label="Who to show">
            {Object.entries(GROUPS).map(([key, { name }]) => (
              <TabsTrigger key={key} value={key}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="mt-4">
        {people.isPending ? (
          <div className="space-y-3" role="status" aria-label="Loading people">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-12 w-full" />
            ))}
          </div>
        ) : people.isError ? (
          <LoadError what="people" onRetry={() => people.refetch()} />
        ) : shown.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {all.length ? "Nobody matches." : "Nobody has signed up yet."}
          </p>
        ) : (
          <Table aria-label="People">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Pick everyone shown"
                    disabled={removable.length === 0}
                    checked={
                      toDelete.length === 0
                        ? false
                        : toDelete.length === removable.length || "indeterminate"
                    }
                    onCheckedChange={(on) => pick(removable, on === true)}
                  />
                </TableHead>
                <TableHead>Person</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Got as far as</TableHead>
                <TableHead className="text-right">Meetings</TableHead>
                <TableHead>Last recorded</TableHead>
                <TableHead>Own key</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {p.isAdmin ? null : (
                      <Checkbox
                        aria-label={`Pick ${p.email}`}
                        checked={picked.has(p.id)}
                        onCheckedChange={(on) => pick([p], on === true)}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">
                      {p.name}
                      {p.isAdmin ? (
                        <span className="font-normal text-muted-foreground"> · You</span>
                      ) : null}
                    </div>
                    <div className="text-muted-foreground">{p.email}</div>
                  </TableCell>
                  <TableCell>{day(p.joinedAt)}</TableCell>
                  <TableCell>
                    {p.ready ? "Got notes" : p.recorded ? "Recorded" : "Signed up"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {p.recorded.toLocaleString()}
                  </TableCell>
                  <TableCell>{p.lastRecordedAt ? day(p.lastRecordedAt) : "—"}</TableCell>
                  <TableCell>{p.ownKey ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </AdminPage>
  );
}
