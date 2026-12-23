import { getTranscriptQueryKey, renameSpeakerMutation, type Transcript } from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import { Input } from "@dictai/ui/components/input";
import { cn } from "@dictai/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { errorMessage, formatTimestamp } from "@/lib/format";

const COLORS = [
  "text-blue-600 dark:text-blue-400",
  "text-emerald-600 dark:text-emerald-400",
  "text-amber-600 dark:text-amber-400",
  "text-fuchsia-600 dark:text-fuchsia-400",
  "text-cyan-600 dark:text-cyan-400",
  "text-rose-600 dark:text-rose-400",
];

function SpeakerChip({
  meetingId,
  label,
  name,
  color,
}: {
  meetingId: string;
  label: string;
  name: string;
  color: string;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const queryClient = useQueryClient();
  const rename = useMutation({
    ...renameSpeakerMutation(),
    onSuccess: () => {
      setEditing(false);
      queryClient.invalidateQueries({
        queryKey: getTranscriptQueryKey({ path: { id: meetingId } }),
      });
      toast.success("Speaker renamed. Regenerate notes to use the new name.");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (editing) {
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim())
            rename.mutate({ path: { id: meetingId, label }, body: { displayName: value.trim() } });
        }}
      >
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-7 w-36"
          autoFocus
        />
        <Button size="sm" type="submit" disabled={rename.isPending}>
          Save
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </form>
    );
  }
  return (
    <Button variant="outline" size="sm" onClick={() => setEditing(true)} className="gap-1.5">
      <span className={cn("font-medium", color)}>{name}</span>
      <Pencil className="size-3 text-muted-foreground" />
    </Button>
  );
}

export function TranscriptView({
  meetingId,
  transcript,
  currentMs,
  onSeek,
}: {
  meetingId: string;
  transcript: Transcript;
  currentMs: number;
  onSeek: (ms: number) => void;
}) {
  const speakerInfo = useMemo(() => {
    const m = new Map<string, { name: string; color: string }>();
    transcript.speakers.forEach((s, i) => {
      m.set(s.label, { name: s.displayName, color: COLORS[i % COLORS.length] ?? "" });
    });
    return m;
  }, [transcript.speakers]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Speakers:</span>
        {transcript.speakers.map((s) => (
          <SpeakerChip
            key={s.label}
            meetingId={meetingId}
            label={s.label}
            name={s.displayName}
            color={speakerInfo.get(s.label)?.color ?? ""}
          />
        ))}
      </div>
      <div className="divide-y rounded-lg border">
        {transcript.utterances.map((u) => {
          const info = speakerInfo.get(u.speakerLabel);
          const active = currentMs >= u.startMs && currentMs < u.endMs;
          return (
            <button
              type="button"
              key={u.id}
              onClick={() => onSeek(u.startMs)}
              className={cn(
                "flex w-full gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/50",
                active && "bg-muted",
              )}
            >
              <span className="w-12 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                {formatTimestamp(u.startMs)}
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm font-medium", info?.color)}>
                  {info?.name ?? `Speaker ${u.speakerLabel}`}
                </span>
                <span className="block leading-relaxed">{u.text}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Transcribed by AssemblyAI{transcript.speechModel ? ` (${transcript.speechModel})` : ""}
        {transcript.language ? ` · language: ${transcript.language}` : ""}
      </p>
    </div>
  );
}
