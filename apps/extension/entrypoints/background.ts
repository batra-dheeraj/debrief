import { createMeeting, deleteMeeting, errorMessage, getMeeting } from "@debrief/api-client";
import { defineBackground } from "wxt/utils/define-background";
import { count, countKeptSteps } from "@/lib/analytics";
import { apiClientFor } from "@/lib/api";
import { deleteChunks } from "@/lib/chunk-store";
import { designToken } from "@/lib/design";
import { type MeetingInfo, meetCodeFromUrl } from "@/lib/meet";
import type { BackgroundMessage, ContentMessage, OffscreenMessage, Result } from "@/lib/messages";
import {
  authItem,
  consentItem,
  micGrantedItem,
  pendingUploadsItem,
  recordingItem,
} from "@/lib/state";

const OFFSCREEN_PATH = "/offscreen.html";

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)],
  });
  if (contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Record Google Meet tab audio and microphone for transcription",
  });
}

async function closeOffscreen() {
  try {
    await chrome.offscreen.closeDocument();
  } catch {
    // Not open.
  }
}

function sendToOffscreen(msg: OffscreenMessage): Promise<Result> {
  return chrome.runtime.sendMessage(msg);
}

async function setBadge(recording: boolean) {
  await chrome.action.setBadgeText({ text: recording ? "REC" : "" });
  if (recording) await chrome.action.setBadgeBackgroundColor({ color: designToken("danger") });
}

async function meetingInfo(tabId: number, url: string | undefined): Promise<MeetingInfo> {
  try {
    const msg: ContentMessage = { type: "get-meeting-info" };
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    return { meetCode: meetCodeFromUrl(url), title: null, participants: [] };
  }
}

const openWelcome = () => chrome.tabs.create({ url: chrome.runtime.getURL("/permissions.html") });

async function startRecording(tabId: number): Promise<Result> {
  // Checked here, not just in the popup, because the keyboard shortcut also starts recordings.
  if (!(await consentItem.getValue())) {
    await openWelcome();
    return { ok: false, error: "Review and accept the data notice first." };
  }
  const auth = await authItem.getValue();
  if (!auth) {
    void count("recording refused", "not connected");
    return { ok: false, error: "Connect the extension to your Debrief account first." };
  }
  if (await recordingItem.getValue()) {
    void count("recording refused", "already recording");
    return { ok: false, error: "Already recording." };
  }

  const tab = await chrome.tabs.get(tabId);
  const meetCode = meetCodeFromUrl(tab.url);
  if (!meetCode) {
    void count("recording refused", "not in a call");
    return { ok: false, error: "Open a Google Meet call to start recording." };
  }

  // Must run while the user gesture (popup click / shortcut) is still valid.
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });

  const info = await meetingInfo(tabId, tab.url);
  apiClientFor(auth.apiUrl, auth.token);
  let meetingId: string;
  try {
    const { data } = await createMeeting({
      body: {
        meetCode,
        title: info.title ?? undefined,
        participants: info.participants,
        startedAt: new Date().toISOString(),
      },
      throwOnError: true,
    });
    meetingId = data.id;
  } catch (err) {
    void count("recording refused", "meeting not created");
    return { ok: false, error: `Could not create meeting: ${errorMessage(err)}` };
  }

  const captureMic = await micGrantedItem.getValue();
  await ensureOffscreen();
  const res = await sendToOffscreen({
    target: "offscreen",
    type: "start",
    streamId,
    meetingId,
    captureMic,
  });
  if (!res.ok) {
    void count("recording refused", "no audio");
    await closeOffscreen();
    return res;
  }
  await recordingItem.setValue({
    meetingId,
    tabId,
    meetCode,
    startedAt: Date.now(),
    phase: "recording",
    micEnabled: captureMic,
  });
  await setBadge(true);
  return { ok: true };
}

type StopReason = "button" | "shortcut" | "left the call" | "disconnected";

async function stopRecording(reason: StopReason): Promise<Result> {
  const rec = await recordingItem.getValue();
  const auth = await authItem.getValue();
  if (rec?.phase !== "recording") return { ok: false, error: "Not recording." };
  if (!auth) return { ok: false, error: "Not connected." };
  await recordingItem.setValue({ ...rec, phase: "uploading" });
  void count("recording stopped", reason);
  await setBadge(false);
  await chrome.action.setBadgeText({ text: "…" });
  // Fire and forget: the offscreen doc reports back with offscreen-finished / offscreen-failed.
  void sendToOffscreen({
    target: "offscreen",
    type: "stop",
    meetingId: rec.meetingId,
    token: auth.token,
    apiUrl: auth.apiUrl,
    durationMs: Date.now() - rec.startedAt,
  });
  return { ok: true };
}

async function retryUpload(meetingId: string): Promise<Result> {
  const auth = await authItem.getValue();
  if (!auth) return { ok: false, error: "Not connected." };
  if (await recordingItem.getValue())
    return { ok: false, error: "Finish the current recording first." };
  await pendingUploadsItem.setValue(
    (await pendingUploadsItem.getValue()).filter((p) => p.meetingId !== meetingId),
  );
  await ensureOffscreen();
  void sendToOffscreen({
    target: "offscreen",
    type: "upload",
    meetingId,
    token: auth.token,
    apiUrl: auth.apiUrl,
  });
  return { ok: true };
}

/** Deletes a recording that couldn't be uploaded, here and in the dashboard. */
async function dismissUpload(meetingId: string): Promise<Result> {
  await deleteChunks(meetingId);
  await pendingUploadsItem.setValue(
    (await pendingUploadsItem.getValue()).filter((p) => p.meetingId !== meetingId),
  );
  const auth = await authItem.getValue();
  if (!auth) return { ok: true };
  try {
    apiClientFor(auth.apiUrl, auth.token);
    const path = { id: meetingId };
    const { data } = await getMeeting({ path, throwOnError: true });
    // The upload may have arrived after all, if only the reply was lost. Then the meeting is fine.
    if (data.status === "recording" || data.status === "uploading") {
      await deleteMeeting({ path, throwOnError: true });
    }
  } catch (err) {
    console.warn("[Debrief] Could not remove the unfinished meeting", err);
  }
  return { ok: true };
}

async function onOffscreenDone(meetingId: string, failure?: { error: string; stage: string }) {
  await recordingItem.setValue(null);
  await chrome.action.setBadgeText({ text: "" });
  await closeOffscreen();
  if (failure && failure.stage === "upload") {
    void count("upload failed");
    const list = await pendingUploadsItem.getValue();
    await pendingUploadsItem.setValue([
      ...list.filter((p) => p.meetingId !== meetingId),
      { meetingId, title: "Meeting recording", error: failure.error, at: Date.now() },
    ]);
  }
}

async function handle(msg: BackgroundMessage, fromTab?: number): Promise<Result> {
  switch (msg.type) {
    case "start-recording":
      return startRecording(msg.tabId);
    case "stop-recording":
      return stopRecording("button");
    case "call-left":
      if ((await recordingItem.getValue())?.tabId !== fromTab) {
        return { ok: false, error: "Not recording this tab." };
      }
      return stopRecording("left the call");
    case "retry-upload":
      void count("upload retried");
      return retryUpload(msg.meetingId);
    case "dismiss-upload":
      void count("upload dismissed");
      return dismissUpload(msg.meetingId);
    case "connect":
      await authItem.setValue({ token: msg.token, apiUrl: msg.apiUrl, webUrl: msg.webUrl });
      void countKeptSteps();
      return { ok: true };
    case "disconnect":
      // Stopping needs the account, so without this the recording would run on with no way to end it.
      await stopRecording("disconnected");
      await authItem.setValue(null);
      return { ok: true };
    case "offscreen-finished":
      await onOffscreenDone(msg.meetingId);
      return { ok: true };
    case "offscreen-failed":
      if (msg.stage === "start") {
        await recordingItem.setValue(null);
        await setBadge(false);
        await closeOffscreen();
      } else {
        await onOffscreenDone(msg.meetingId, msg);
      }
      return { ok: true };
  }
}

export default defineBackground(() => {
  chrome.runtime.onMessage.addListener(
    (msg: BackgroundMessage & { target?: string }, sender, sendResponse) => {
      if (msg.target === "offscreen") return false;
      handle(msg, sender.tab?.id)
        .then(sendResponse)
        .catch((err) => sendResponse({ ok: false, error: errorMessage(err) }));
      return true;
    },
  );

  // Keyboard shortcut counts as a user gesture, so it can start tab capture.
  chrome.commands.onCommand.addListener(async (command, tab) => {
    if (command !== "toggle-recording") return;
    const rec = await recordingItem.getValue();
    if (rec) await stopRecording("shortcut");
    else if (tab?.id) await startRecording(tab.id);
  });

  // Stop when the Meet tab closes or leaves the call.
  chrome.tabs.onRemoved.addListener(async (tabId) => {
    const rec = await recordingItem.getValue();
    if (rec?.tabId === tabId && rec.phase === "recording") await stopRecording("left the call");
  });
  // Without the "tabs" permission Chrome hides URLs of other sites, so a missing URL means the
  // tab left Meet. Those navigations only show up as a "loading" status.
  chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
    if (!change.url && change.status !== "loading") return;
    const rec = await recordingItem.getValue();
    if (
      rec?.tabId === tabId &&
      rec.phase === "recording" &&
      meetCodeFromUrl(tab.url) !== rec.meetCode
    ) {
      await stopRecording("left the call");
    }
  });

  // If the browser restarted mid-recording, the offscreen doc is gone; chunks remain in IndexedDB.
  chrome.runtime.onStartup.addListener(async () => {
    const rec = await recordingItem.getValue();
    if (rec)
      await onOffscreenDone(rec.meetingId, {
        error: "Browser closed during recording",
        stage: "upload",
      });
  });

  chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason === "install") {
      await openWelcome();
    }
  });
});
