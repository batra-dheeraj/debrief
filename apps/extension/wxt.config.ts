import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

const API_URL = process.env.WXT_API_URL ?? "http://localhost:8787";
const WEB_URL = process.env.WXT_WEB_URL ?? "http://localhost:5173";
/** Where presigned uploads go (MinIO locally, your S3/R2 bucket in prod). */
const UPLOAD_ORIGIN = process.env.WXT_UPLOAD_ORIGIN ?? "http://localhost:9000";

/** So a build for local testing is never mistaken for the one from the Chrome Web Store. */
const isLocal = new URL(API_URL).hostname === "localhost";

/** Chrome match patterns ignore ports, so match on scheme + host only. */
const origin = (u: string) => {
  const url = new URL(u);
  return `${url.protocol}//${url.hostname}/*`;
};

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss()],
    define: {
      "import.meta.env.WXT_WEB_URL": JSON.stringify(WEB_URL),
      "import.meta.env.WXT_WEB_MATCH": JSON.stringify(origin(WEB_URL)),
    },
  }),
  manifest: {
    name: isLocal ? "Debrief TEST" : "Debrief: Meeting Recorder",
    description: "Record Google Meet calls and get AI transcripts and structured notes.",
    permissions: ["tabCapture", "offscreen", "storage"],
    host_permissions: [
      ...new Set(["https://meet.google.com/*", origin(API_URL), origin(UPLOAD_ORIGIN)]),
    ],
    action: { default_title: isLocal ? "Debrief TEST" : "Debrief" },
    commands: {
      "toggle-recording": {
        suggested_key: { default: "Alt+Shift+R" },
        description: "Start or stop recording the current Google Meet",
      },
    },
  },
});
