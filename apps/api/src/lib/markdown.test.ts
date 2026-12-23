import { describe, expect, it } from "vitest";
import { meetingToMarkdown } from "./markdown.js";

describe("meetingToMarkdown", () => {
  it("renders notes and transcript", () => {
    const md = meetingToMarkdown({
      title: "Weekly sync",
      startedAt: new Date("2026-12-01T10:00:00Z"),
      durationMs: 65_000,
      notes: {
        title: "Weekly sync",
        tldr: "All good.",
        summary: "Short meeting.",
        topics: [{ title: "Status", summary: "Fine", startMs: 5000, endMs: 60000 }],
        keyPoints: [],
        decisions: [{ text: "Keep going", speaker: null }],
        actionItems: [{ id: "ai_1", text: "Send recap", owner: "Ana", due: null, done: true }],
        openQuestions: [],
      },
      lines: [{ speaker: "Ana", startMs: 3723_000, text: "Hello" }],
    });
    expect(md).toContain("# Weekly sync");
    expect(md).toContain("### Status (00:05)");
    expect(md).toContain("- [x] Send recap (owner: Ana)");
    expect(md).toContain("**[1:02:03] Ana:** Hello");
    expect(md).not.toContain("## Key points");
  });
});
