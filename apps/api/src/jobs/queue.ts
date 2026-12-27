import { PgBoss } from "pg-boss";
import { env } from "../env.js";
import { reportError } from "../lib/error-reports.js";
import {
  ingestTranscript,
  pollPendingTranscripts,
  restartStuckNotes,
  startTranscription,
  structureMeeting,
} from "../services/pipeline.js";

type Jobs = {
  transcribe: { meetingId: string; language?: string };
  structure: { meetingId: string };
  "ingest-transcript": { assemblyaiId: string };
  "poll-transcripts": Record<string, never>;
};
export type JobName = keyof Jobs;

const RETRY_LIMIT = 2;
let boss: PgBoss | undefined;

export async function enqueue<N extends JobName>(name: N, data: Jobs[N]) {
  if (!boss) throw new Error("Job queue not started");
  await boss.send(name, data, { retryLimit: RETRY_LIMIT, retryDelay: 30, retryBackoff: true });
}

export async function startQueue() {
  boss = new PgBoss(env().DATABASE_URL);
  boss.on("error", (err) => reportError("pg-boss", err));
  await boss.start();
  for (const name of [
    "transcribe",
    "structure",
    "ingest-transcript",
    "poll-transcripts",
  ] as const) {
    await boss.createQueue(name);
  }

  await boss.work<Jobs["transcribe"]>("transcribe", async ([job]) => {
    if (!job) return;
    const { meetingId, language } = job.data;
    await startTranscription(meetingId, job.retryCount >= RETRY_LIMIT, language);
  });
  await boss.work<Jobs["structure"]>("structure", async ([job]) => {
    if (job) await structureMeeting(job.data.meetingId, job.retryCount >= RETRY_LIMIT);
  });
  await boss.work<Jobs["ingest-transcript"]>("ingest-transcript", async ([job]) => {
    if (job) await ingestTranscript(job.data.assemblyaiId, enqueue);
  });
  await boss.work("poll-transcripts", async () => {
    await pollPendingTranscripts(enqueue);
    await restartStuckNotes(enqueue);
  });
  await boss.schedule("poll-transcripts", "* * * * *");
  console.log("[pg-boss] workers started");
}

export async function stopQueue() {
  await boss?.stop({ graceful: true });
}
