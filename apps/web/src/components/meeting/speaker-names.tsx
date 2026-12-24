import {
  getMeetingQueryKey,
  getNotesQueryKey,
  getTranscriptQueryKey,
  renameSpeakerMutation,
  type Transcript,
} from "@dictai/api-client";
import { Button } from "@dictai/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@dictai/ui/components/dropdown-menu";
import { Input } from "@dictai/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/format";

/** One button per voice. Pick a name from the call, or type one. */
export function SpeakerNames({
  meetingId,
  transcript,
  names,
}: {
  meetingId: string;
  transcript: Transcript;
  names: string[];
}) {
  if (transcript.speakers.length === 0) return null;
  const unnamed = transcript.speakers.some((s) => s.displayName === `Speaker ${s.label}`);
  return (
    <div className={`space-y-3 rounded-2xl ${unnamed ? "bg-muted p-4" : ""}`}>
      {unnamed ? (
        <p className="text-sm">
          <strong className="font-medium">Who’s who?</strong>{" "}
          <span className="text-muted-foreground">
            Name each voice and your notes update to match.
          </span>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {transcript.speakers.map((s) => (
          <SpeakerName
            key={s.label}
            meetingId={meetingId}
            label={s.label}
            name={s.displayName}
            names={names}
            quote={
              // The longest line is the easiest to recognise someone by.
              transcript.utterances
                .filter((u) => u.speakerLabel === s.label)
                .reduce((best, u) => (u.text.length > best.length ? u.text : best), "")
            }
          />
        ))}
      </div>
    </div>
  );
}

function SpeakerName({
  meetingId,
  label,
  name,
  names,
  quote,
}: {
  meetingId: string;
  label: string;
  name: string;
  names: string[];
  quote: string;
}) {
  const [typing, setTyping] = useState(false);
  const queryClient = useQueryClient();
  const path = { path: { id: meetingId } };
  const rename = useMutation({
    ...renameSpeakerMutation(),
    onSuccess: async () => {
      await Promise.all(
        [getTranscriptQueryKey(path), getNotesQueryKey(path), getMeetingQueryKey(path)].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      );
      setTyping(false);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const save = (displayName: string) => {
    if (displayName === name) setTyping(false);
    else rename.mutate({ path: { id: meetingId, label }, body: { displayName } });
  };

  if (typing) {
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("name")).trim();
          if (value) save(value);
        }}
      >
        <Input
          name="name"
          aria-label={`Name for ${name}`}
          defaultValue={name === `Speaker ${label}` ? "" : name}
          placeholder="Their name"
          maxLength={100}
          className="h-8 w-40 bg-card"
          autoFocus
        />
        <Button size="sm" type="submit" disabled={rename.isPending}>
          Save
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setTyping(false)}>
          Cancel
        </Button>
      </form>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={rename.isPending}>
          {rename.isPending ? "Saving…" : name}
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="font-normal">
          <span className="font-medium">Who said this?</span>
          {quote ? (
            <span className="mt-1 line-clamp-3 text-muted-foreground">“{quote}”</span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {names.map((n) => (
          <DropdownMenuItem key={n} onSelect={() => save(n)}>
            <span className="min-w-0 flex-1 truncate">{n}</span>
            {n === name ? <Check /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={() => setTyping(true)}>
          <Pencil /> Someone else…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
