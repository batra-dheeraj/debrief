import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { closeDb } from "./db/client.js";
import { env } from "./env.js";
import { startQueue, stopQueue } from "./jobs/queue.js";
import { stopAnalytics } from "./lib/analytics.js";
import { startErrorReports, stopErrorReports } from "./lib/error-reports.js";
import { ensureBucket } from "./lib/storage.js";

const e = env();
startErrorReports();
await ensureBucket();
await startQueue();
const server = serve({ fetch: createApp().fetch, port: e.PORT }, (info) => {
  console.log(`Debrief API listening on http://localhost:${info.port} (docs: /docs)`);
});

async function shutdown() {
  server.close();
  await stopQueue();
  await closeDb();
  await stopAnalytics();
  await stopErrorReports();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
