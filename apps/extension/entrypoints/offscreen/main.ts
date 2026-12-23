import { apiErrorMessage } from "@/lib/api";
import type { BackgroundMessage, OffscreenMessage, Result } from "@/lib/messages";
import { startRecording, stopRecording, uploadRecording } from "@/lib/recorder";

function notify(msg: BackgroundMessage) {
  void chrome.runtime.sendMessage(msg);
}

async function upload(meetingId: string, apiUrl: string, token: string, durationMs?: number) {
  try {
    await uploadRecording({ meetingId, apiUrl, token, durationMs });
    notify({ type: "offscreen-finished", meetingId });
  } catch (err) {
    notify({ type: "offscreen-failed", meetingId, error: apiErrorMessage(err), stage: "upload" });
  }
}

chrome.runtime.onMessage.addListener((msg: OffscreenMessage, _sender, sendResponse) => {
  if (msg.target !== "offscreen") return false;
  (async (): Promise<Result> => {
    switch (msg.type) {
      case "start":
        try {
          await startRecording(msg);
          return { ok: true };
        } catch (err) {
          notify({
            type: "offscreen-failed",
            meetingId: msg.meetingId,
            error: apiErrorMessage(err),
            stage: "start",
          });
          return { ok: false, error: `Could not capture audio: ${apiErrorMessage(err)}` };
        }
      case "stop":
        // If this document was recreated, nothing is live, but chunks are still in IndexedDB.
        await stopRecording();
        void upload(msg.meetingId, msg.apiUrl, msg.token, msg.durationMs);
        return { ok: true };
      case "upload":
        void upload(msg.meetingId, msg.apiUrl, msg.token);
        return { ok: true };
    }
  })().then(sendResponse);
  return true;
});
