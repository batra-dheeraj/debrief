import { describe, expect, it } from "vitest";
import { renderTranscriptForPrompt } from "./prompt.js";

describe("renderTranscriptForPrompt", () => {
  it("prefixes each line with a timestamp and speaker", () => {
    expect(
      renderTranscriptForPrompt([
        { speaker: "Ana", startMs: 0, text: "Hi" },
        { speaker: "Speaker B", startMs: 61_500, text: "Hello" },
      ]),
    ).toBe("[00:00] Ana: Hi\n[01:01] Speaker B: Hello");
  });
});
