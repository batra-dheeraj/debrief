import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LlmNotesSchema, MeetingNotesSchema, toMeetingNotes } from "./notes-schema.js";

const llm = {
  title: "Q3 planning",
  tldr: "Agreed to ship v2 in September.",
  summary: "The team reviewed the roadmap.",
  topics: [{ title: "Roadmap", summary: "Reviewed", startSeconds: 12.4, endSeconds: 95 }],
  keyPoints: ["Budget is approved"],
  decisions: [
    { text: "Ship v2 in September", speaker: "Priya" },
    { text: "Hire QA", speaker: "" },
  ],
  actionItems: [
    { text: "Draft launch plan", owner: "Sam", due: "Friday" },
    { text: "Book venue", owner: "", due: " " },
  ],
  openQuestions: ["Pricing?"],
};

describe("notes schema", () => {
  it("maps LLM output to stored notes", () => {
    const notes = toMeetingNotes(LlmNotesSchema.parse(llm));
    expect(MeetingNotesSchema.parse(notes)).toEqual(notes);
    expect(notes.topics[0]).toMatchObject({ startMs: 12400, endMs: 95000 });
    expect(notes.decisions[1]?.speaker).toBeNull();
    expect(notes.actionItems).toEqual([
      { id: "ai_1", text: "Draft launch plan", owner: "Sam", due: "Friday", done: false },
      { id: "ai_2", text: "Book venue", owner: null, due: null, done: false },
    ]);
  });

  it("rejects extra properties from the LLM", () => {
    expect(() => LlmNotesSchema.parse({ ...llm, extra: 1 })).toThrow();
  });

  it("produces a provider-portable JSON schema", () => {
    const schema = JSON.stringify(z.toJSONSchema(LlmNotesSchema, { target: "draft-7" }));
    expect(schema).not.toContain("$ref");
    expect(schema).not.toContain("nullable");
    expect(schema).toContain('"additionalProperties":false');
  });
});
