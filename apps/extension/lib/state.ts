import type { SendEventData } from "@debrief/api-client";
import { storage } from "wxt/utils/storage";

export type Auth = { token: string; apiUrl: string; webUrl: string } | null;

export type RecordingState = {
  meetingId: string;
  tabId: number;
  meetCode: string | null;
  startedAt: number;
  phase: "recording" | "uploading";
  micEnabled: boolean;
} | null;

export type PendingUpload = { meetingId: string; title: string; error: string; at: number };

/** A step waiting to be counted once the account is connected. See analytics.ts. */
export type Step = Pick<SendEventData["body"], "event" | "reason" | "name"> & { at: number };

export const authItem = storage.defineItem<Auth>("local:auth", { fallback: null });
export const recordingItem = storage.defineItem<RecordingState>("local:recording", {
  fallback: null,
});
export const pendingUploadsItem = storage.defineItem<PendingUpload[]>("local:pendingUploads", {
  fallback: [],
});
export const micGrantedItem = storage.defineItem<boolean>("local:micGranted", { fallback: false });
/** Set once the user has agreed to the data notice. Nothing is recorded before that. */
export const consentItem = storage.defineItem<boolean>("local:consent", { fallback: false });
export const stepsItem = storage.defineItem<Step[]>("local:steps", { fallback: [] });
