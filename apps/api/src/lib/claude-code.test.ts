import { describe, expect, it } from "vitest";
import { ClaudeCodeError, claudeCodeEnv, parseClaudeCodeOutput } from "./claude-code.js";

describe("Claude Code provider", () => {
  it("never passes the API key or app secrets to the CLI", () => {
    expect(
      claudeCodeEnv({ HOME: "/h", ANTHROPIC_API_KEY: "k", DATABASE_URL: "d", CLAUDECODE: "1" }),
    ).toEqual({ HOME: "/h" });
  });

  it("returns the structured output", () => {
    const out = JSON.stringify({ is_error: false, result: "", structured_output: { a: 1 } });
    expect(parseClaudeCodeOutput(out)).toEqual({ a: 1 });
  });

  it("surfaces CLI errors such as usage limits", () => {
    const out = JSON.stringify({ is_error: true, result: "limit reached" });
    expect(() => parseClaudeCodeOutput(out)).toThrow(ClaudeCodeError);
    expect(() => parseClaudeCodeOutput(out)).toThrow("limit reached");
  });

  it("rejects a result without structured output", () => {
    expect(() => parseClaudeCodeOutput(JSON.stringify({ is_error: false }))).toThrow(
      "no structured output",
    );
  });
});
