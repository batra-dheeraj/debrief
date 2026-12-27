import { errorMessage, exportMeeting, getMeetingOptions } from "@debrief/api-client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@debrief/ui/components/alert-dialog";
import { Button } from "@debrief/ui/components/button";
import { Card, CardContent } from "@debrief/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@debrief/ui/components/dropdown-menu";
import { Input } from "@debrief/ui/components/input";
import { Skeleton } from "@debrief/ui/components/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@debrief/ui/components/tabs";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Copy,
  Download,
  EllipsisVertical,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { NotesView } from "@/components/meeting/notes-view";
import { SpeakerNames } from "@/components/meeting/speaker-names";
import { TranscriptView } from "@/components/meeting/transcript-view";
import { useMeeting } from "@/components/meeting/use-meeting";
import { OWN_KEY_HASH } from "@/components/own-key-card";
import { SiteHeader } from "@/components/site-header";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatDuration, isProcessing, STATUS_LABEL } from "@/lib/format";
import { suggestedNames } from "@/lib/names";

export const Route = createFileRoute("/_app/meetings/$meetingId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(getMeetingOptions({ path: { id: params.meetingId } })),
  component: MeetingPage,
  errorComponent: ({ error }) => (
    <div className="p-6">
      <p className="text-destructive">{errorMessage(error)}</p>
      <Link to="/meetings" className="text-sm underline">
        Back to meetings
      </Link>
    </div>
  ),
});

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <Card role="alert">
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-medium">The {what} didn’t load</p>
          <p className="text-sm text-muted-foreground">
            Nothing is lost. Check your connection and try again.
          </p>
        </div>
        <Button onClick={onRetry}>
          <RotateCcw /> Try again
        </Button>
      </CardContent>
    </Card>
  );
}

function MeetingPage() {
  const { meetingId } = Route.useParams();
  const { me } = Route.useRouteContext();
  const path = { path: { id: meetingId } };
  const navigate = useNavigate();
  const audioRef = useRef<HTMLAudioElement>(null);
  /** Set while the player looks for the end of the recording, to learn its length. */
  const findingEnd = useRef(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { meeting, transcript, notes, audio, hasTranscript, update, regenerate, retry, remove } =
    useMeeting(meetingId);
  const m = meeting.data;

  const seek = useCallback((ms: number) => {
    const el = audioRef.current;
    if (!el) return;
    findingEnd.current = false;
    el.currentTime = ms / 1000;
    void el.play();
  }, []);

  async function getMarkdown() {
    const { data } = await exportMeeting({
      ...path,
      query: { format: "md" },
      parseAs: "text",
      throwOnError: true,
    });
    return String(data);
  }

  if (!m) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <>
      <SiteHeader
        title={
          <Link
            to="/meetings"
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Meetings
          </Link>
        }
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Meeting actions">
                <EllipsisVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={m.status !== "ready"}
                onSelect={async () => {
                  await navigator.clipboard.writeText(await getMarkdown());
                  toast.success("Copied as Markdown");
                }}
              >
                <Copy /> Copy as Markdown
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={m.status !== "ready"}
                onSelect={async () => {
                  const blob = new Blob([await getMarkdown()], { type: "text/markdown" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${m.title.replace(/[^\w\- ]+/g, "").trim() || "meeting"}.md`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                <Download /> Export .md
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={m.status !== "ready" && m.status !== "failed"}
                onSelect={() => regenerate.mutate(path)}
              >
                <RefreshCw /> Regenerate notes
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2 /> Delete meeting
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <div className="flex flex-col gap-6 p-4 lg:p-6">
        <div className="flex flex-col gap-2">
          {editingTitle ? (
            <form
              className="flex max-w-xl gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const title = String(new FormData(e.currentTarget).get("title")).trim();
                if (title)
                  update.mutate(
                    { ...path, body: { title } },
                    { onSuccess: () => setEditingTitle(false) },
                  );
              }}
            >
              <Input name="title" defaultValue={m.title} autoFocus />
              <Button type="submit" disabled={update.isPending}>
                Save
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditingTitle(false)}>
                Cancel
              </Button>
            </form>
          ) : (
            <button
              type="button"
              className="text-left text-2xl font-semibold tracking-tight hover:underline decoration-dashed underline-offset-4"
              onClick={() => setEditingTitle(true)}
              title="Rename"
            >
              {m.title}
            </button>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <StatusBadge status={m.status} />
            <span>{formatDate(m.startedAt)}</span>
            <span>·</span>
            <span>{formatDuration(m.durationMs)}</span>
            {m.meetCode ? (
              <>
                <span>·</span>
                <span className="font-mono">{m.meetCode}</span>
              </>
            ) : null}
            {m.speakerCount ? (
              <>
                <span>·</span>
                <span>{m.speakerCount} speakers</span>
              </>
            ) : null}
          </div>
        </div>

        {audio.data ? (
          // biome-ignore lint/a11y/useMediaCaption: transcript is shown alongside the player
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={audio.data.url}
            className="w-full"
            // Chrome's recorder leaves the length out of the file. Jumping past the end makes the
            // player work it out; then it goes back to the start.
            onLoadedMetadata={(e) => {
              if (e.currentTarget.duration !== Number.POSITIVE_INFINITY) return;
              findingEnd.current = true;
              e.currentTarget.currentTime = Number.MAX_SAFE_INTEGER;
            }}
            onDurationChange={(e) => {
              if (!findingEnd.current || !Number.isFinite(e.currentTarget.duration)) return;
              findingEnd.current = false;
              e.currentTarget.currentTime = 0;
            }}
            onTimeUpdate={(e) => {
              if (!findingEnd.current) setCurrentMs(e.currentTarget.currentTime * 1000);
            }}
          />
        ) : null}

        {m.status === "failed" ? (
          <Card className="border-destructive/50">
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-medium text-destructive">Processing failed</p>
                <p className="text-sm text-muted-foreground">{m.error ?? "Unknown error"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* The API says so in the message when a key would help. */}
                {m.error?.includes("own AssemblyAI key") ? (
                  <Button asChild variant="outline">
                    <Link to="/settings" hash={OWN_KEY_HASH}>
                      Open key settings
                    </Link>
                  </Button>
                ) : null}
                <Button onClick={() => retry.mutate(path)} disabled={retry.isPending}>
                  <RotateCcw /> Retry
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : isProcessing(m.status) && m.status !== "structuring" ? (
          <Card>
            <CardContent className="flex items-center gap-3 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              <div>
                <p className="font-medium text-foreground">{STATUS_LABEL[m.status]}…</p>
                <p className="text-sm">
                  {m.status === "recording"
                    ? "This meeting is still being recorded by the extension."
                    : "AssemblyAI is transcribing the recording. This usually takes under a minute per 10 minutes of audio."}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Not while the notes are being written, because they'd be saved with the old name. */}
        {m.status === "ready" && transcript.data ? (
          <SpeakerNames
            meetingId={meetingId}
            transcript={transcript.data}
            names={suggestedNames(m.participants, me.name)}
          />
        ) : null}

        {hasTranscript ? (
          <Tabs defaultValue="notes">
            <TabsList>
              <TabsTrigger value="notes">Notes</TabsTrigger>
              <TabsTrigger value="transcript">Transcript</TabsTrigger>
            </TabsList>
            <TabsContent value="notes" className="mt-4">
              {m.status === "structuring" ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Writing structured notes…
                </div>
              ) : notes.data ? (
                <NotesView
                  meetingId={meetingId}
                  data={notes.data}
                  onSeek={seek}
                  onRegenerate={() => regenerate.mutate(path)}
                  regenerating={regenerate.isPending}
                />
              ) : notes.isError ? (
                <LoadError what="notes" onRetry={() => notes.refetch()} />
              ) : (
                <Skeleton className="h-64 w-full" />
              )}
            </TabsContent>
            <TabsContent value="transcript" className="mt-4">
              {transcript.data ? (
                <TranscriptView transcript={transcript.data} currentMs={currentMs} onSeek={seek} />
              ) : transcript.isError ? (
                <LoadError what="transcript" onRetry={() => transcript.refetch()} />
              ) : (
                <Skeleton className="h-64 w-full" />
              )}
            </TabsContent>
          </Tabs>
        ) : null}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this meeting?</AlertDialogTitle>
            <AlertDialogDescription>
              The recording, transcript and notes will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                remove.mutate(path, { onSuccess: () => navigate({ to: "/meetings" }) })
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
