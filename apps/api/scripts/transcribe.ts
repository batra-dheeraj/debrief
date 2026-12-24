/**
 * Smoke test against the real AssemblyAI API, no DB or S3 needed:
 *   pnpm --filter @debrief/api script:transcribe ./sample.mp3
 */
import { readFileSync } from "node:fs";
import * as aai from "../src/lib/assemblyai.js";
import { generateNotes } from "../src/lib/llm.js";
import { NOTES_SYSTEM_PROMPT, renderTranscriptForPrompt } from "../src/services/prompt.js";

const file = process.argv[2];
if (!file) throw new Error("Usage: script:transcribe <audio-file>");

const url = await aai.uploadAudio(readFileSync(file));
const { id } = await aai.submitTranscript({ audioUrl: url });
console.log("Submitted transcript", id);
let t = await aai.getTranscript(id);
while (t.status === "queued" || t.status === "processing") {
  await new Promise((r) => setTimeout(r, 3000));
  t = await aai.getTranscript(id);
  process.stdout.write(".");
}
console.log(`\nStatus: ${t.status} (${t.speech_model_used ?? "?"})`);
if (t.status === "error") throw new Error(t.error ?? "unknown");
const lines = (t.utterances ?? []).map((u) => ({
  speaker: `Speaker ${u.speaker}`,
  startMs: u.start,
  text: u.text,
}));
console.log(renderTranscriptForPrompt(lines));

const res = await generateNotes(NOTES_SYSTEM_PROMPT, renderTranscriptForPrompt(lines));
console.log(`Notes by ${res.model} (${res.provider}):`);
console.log(JSON.stringify(res.notes, null, 2));
