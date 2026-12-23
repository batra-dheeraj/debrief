import type { MeetingNotes } from "./notes-schema.js";
import { formatTimestamp } from "./time.js";

export function meetingToMarkdown(opts: {
  title: string;
  startedAt: Date;
  durationMs: number | null;
  notes: MeetingNotes | null;
  lines: { speaker: string; startMs: number; text: string }[];
}): string {
  const { notes } = opts;
  const out: string[] = [`# ${opts.title}`, ""];
  out.push(
    `_${opts.startedAt.toUTCString()}${opts.durationMs ? ` · ${formatTimestamp(opts.durationMs)}` : ""} · recorded with Debrief_`,
    "",
  );
  if (notes) {
    out.push(`> ${notes.tldr}`, "", "## Summary", "", notes.summary, "");
    if (notes.keyPoints.length)
      out.push("## Key points", "", ...notes.keyPoints.map((k) => `- ${k}`), "");
    if (notes.topics.length) {
      out.push("## Topics", "");
      for (const t of notes.topics)
        out.push(`### ${t.title} (${formatTimestamp(t.startMs)})`, "", t.summary, "");
    }
    if (notes.decisions.length)
      out.push(
        "## Decisions",
        "",
        ...notes.decisions.map((d) => `- ${d.text}${d.speaker ? ` (${d.speaker})` : ""}`),
        "",
      );
    if (notes.actionItems.length)
      out.push(
        "## Action items",
        "",
        ...notes.actionItems.map(
          (a) =>
            `- [${a.done ? "x" : " "}] ${a.text}${a.owner ? ` (owner: ${a.owner})` : ""}${a.due ? ` (due: ${a.due})` : ""}`,
        ),
        "",
      );
    if (notes.openQuestions.length)
      out.push("## Open questions", "", ...notes.openQuestions.map((q) => `- ${q}`), "");
  }
  if (opts.lines.length) {
    out.push("## Transcript", "");
    for (const l of opts.lines)
      out.push(`**[${formatTimestamp(l.startMs)}] ${l.speaker}:** ${l.text}`, "");
  }
  return out.join("\n");
}
