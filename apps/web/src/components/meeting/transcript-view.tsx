import type { Transcript } from "@debrief/api-client";
import { cn } from "@debrief/ui/lib/utils";
import { useMemo } from "react";
import { clicks } from "@/lib/analytics";
import { formatTimestamp } from "@/lib/format";

const COLORS = [
  "text-name-1",
  "text-name-2",
  "text-name-3",
  "text-name-4",
  "text-name-5",
  "text-name-6",
];

export function TranscriptView({
  transcript,
  currentMs,
  onSeek,
}: {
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
      <div className="-mx-3">
        {transcript.utterances.map((u) => {
          const info = speakerInfo.get(u.speakerLabel);
          const active = currentMs >= u.startMs && currentMs < u.endMs;
          return (
            <button
              {...clicks("transcript line")}
              type="button"
              key={u.id}
              onClick={() => onSeek(u.startMs)}
              className={cn(
                "flex w-full gap-4 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted",
                active && "bg-muted",
              )}
            >
              <span className="w-12 shrink-0 text-sm tabular-nums text-muted-foreground">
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
