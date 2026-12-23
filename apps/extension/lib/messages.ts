import type { MeetingInfo } from "./meet";

/** Messages handled by the background service worker. */
export type BackgroundMessage =
  | { type: "start-recording"; tabId: number }
  | { type: "stop-recording" }
  | { type: "retry-upload"; meetingId: string }
  | { type: "dismiss-upload"; meetingId: string }
  | { type: "connect"; token: string; apiUrl: string; webUrl: string }
  | { type: "disconnect" }
  | { type: "offscreen-finished"; meetingId: string }
  | { type: "offscreen-failed"; meetingId: string; error: string; stage: "start" | "upload" };

/** Messages handled by the offscreen recorder document. */
export type OffscreenMessage =
  | {
      target: "offscreen";
      type: "start";
      streamId: string;
      meetingId: string;
      captureMic: boolean;
    }
  | {
      target: "offscreen";
      type: "stop";
      meetingId: string;
      token: string;
      apiUrl: string;
      durationMs: number;
    }
  | { target: "offscreen"; type: "upload"; meetingId: string; token: string; apiUrl: string };

/** Messages handled by the Meet content script. */
export type ContentMessage = { type: "get-meeting-info" };
export type ContentResponse = MeetingInfo;

export type Result = { ok: true } | { ok: false; error: string };
