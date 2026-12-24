/**
 * Checks the notes writer against meetings with known answers. Run it after changing the prompt,
 * the model or the notes format: `pnpm eval:notes`. It calls the real model and uses credit.
 */
import { readFileSync } from "node:fs";
import { generateNotes } from "../src/lib/llm.js";
import { NOTES_SYSTEM_PROMPT } from "../src/services/prompt.js";

type Range = [min: number, max: number];
type Case = { decisions: Range; actions: Range; transcript: string[] };
const cases: Record<string, Case> = JSON.parse(
  readFileSync(new URL("./notes.cases.json", import.meta.url), "utf8"),
);

/** Twenty-six minutes of status talk with one decision and two tasks buried in it. */
const TALK = [
  "Traffic was up a bit compared with last month, mostly from search.",
  "I think that's the blog posts, people keep sharing the one about onboarding.",
  "The bounce rate looks about the same as before, nothing surprising there.",
  "The support inbox was quiet, a few questions about exports.",
];
const BURIED: Record<number, string> = {
  60: "Speaker A: Okay, let's go with the two plan pricing then, everyone fine? Yes, done.",
  120: "Speaker B: I'll rewrite the help page this week.",
  200: "Speaker C: And I can call the vendor tomorrow about the invoice.",
};
cases.long = {
  decisions: [1, 3],
  actions: [2, 4],
  transcript: Array.from({ length: 260 }, (_, i) => {
    const time = [Math.floor(i / 10), (i % 10) * 6].map((n) => String(n).padStart(2, "0"));
    return `[${time.join(":")}] ${BURIED[i] ?? `Speaker ${"ABC"[i % 3]}: ${TALK[i % TALK.length]}`}`;
  }),
};

const inRange = (n: number, [min, max]: Range) => n >= min && n <= max;
const results = await Promise.all(
  Object.entries(cases).map(async ([name, c]) => {
    try {
      const { notes } = await generateNotes(NOTES_SYSTEM_PROMPT, c.transcript.join("\n"));
      const [d, a] = [notes.decisions.length, notes.actionItems.length];
      const ok = inRange(d, c.decisions) && inRange(a, c.actions);
      console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${d} decisions, ${a} to-dos`);
      return ok;
    } catch (err) {
      console.log(`FAIL ${name}: ${err instanceof Error ? err.message : err}`);
      return false;
    }
  }),
);
process.exit(results.every(Boolean) ? 0 : 1);
