import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { env } from "../env.js";
import * as aai from "./assemblyai.js";
import { ClaudeCodeError, claudeCodeJson } from "./claude-code.js";
import { PermanentError } from "./errors.js";
import { type LlmNotes, LlmNotesSchema } from "./notes-schema.js";

export type NotesResult = {
  notes: LlmNotes;
  model: string;
  provider: "anthropic" | "claude-code" | "assemblyai";
};

/** Non-retryable failure (auth, quota, refusal): the pipeline surfaces it instead of retrying. */
export class LlmProviderError extends PermanentError {}

let client: Anthropic | undefined;
function anthropic() {
  // Reads ANTHROPIC_API_KEY from the environment.
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY });
  return client;
}

async function notesWithClaude(system: string, user: string): Promise<NotesResult> {
  try {
    // Streaming: long transcripts mean long input, so avoid HTTP timeouts.
    const stream = anthropic().beta.messages.stream({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      // If the model declines, the API reruns the request on a fallback model.
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: zodOutputFormat(LlmNotesSchema) },
      system,
      messages: [{ role: "user", content: user }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") {
      throw new LlmProviderError(
        `Claude declined to summarise this meeting (${msg.stop_details?.category ?? "unknown"})`,
      );
    }
    if (msg.stop_reason === "max_tokens") throw new Error("Claude output was cut off (max_tokens)");
    if (!msg.parsed_output) throw new Error("Claude returned notes that did not match the schema");
    return { notes: msg.parsed_output, model: msg.model, provider: "anthropic" };
  } catch (err) {
    if (err instanceof Anthropic.APIError && err.status !== 429 && (err.status ?? 500) < 500) {
      throw new LlmProviderError(`Anthropic API ${err.status}: ${err.message}`);
    }
    throw err;
  }
}

function notesJsonSchema() {
  const jsonSchema = z.toJSONSchema(LlmNotesSchema, { target: "draft-7" }) as Record<
    string,
    unknown
  >;
  delete jsonSchema.$schema;
  return jsonSchema;
}

/** Uses the Claude Code login on this machine instead of an API key. */
async function notesWithClaudeCode(system: string, user: string): Promise<NotesResult> {
  const model = env().ANTHROPIC_MODEL;
  try {
    const output = await claudeCodeJson({ model, system, user, jsonSchema: notesJsonSchema() });
    return { notes: LlmNotesSchema.parse(output), model, provider: "claude-code" };
  } catch (err) {
    if (err instanceof ClaudeCodeError) throw new LlmProviderError(err.message);
    throw err;
  }
}

async function notesWithAssemblyAI(
  system: string,
  user: string,
  apiKey?: string,
): Promise<NotesResult> {
  const res = await aai.chatJson({
    apiKey,
    schemaName: "meeting_notes",
    jsonSchema: notesJsonSchema(),
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return {
    notes: LlmNotesSchema.parse(JSON.parse(res.content)),
    model: res.model,
    provider: "assemblyai",
  };
}

/**
 * Turn a rendered transcript into structured notes with the configured provider. `assemblyaiKey`
 * is the user's own key, and only matters when that provider is AssemblyAI.
 */
export function generateNotes(
  system: string,
  transcript: string,
  assemblyaiKey?: string,
): Promise<NotesResult> {
  const user = `Meeting transcript:\n\n${transcript}`;
  switch (env().NOTES_LLM_PROVIDER) {
    case "anthropic":
      return notesWithClaude(system, user);
    case "claude-code":
      return notesWithClaudeCode(system, user);
    case "assemblyai":
      return notesWithAssemblyAI(system, user, assemblyaiKey);
  }
}
