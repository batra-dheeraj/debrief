import { storage } from "wxt/utils/storage";
import { DEFAULT_API_URL, DEFAULT_WEB_URL } from "./config";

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

export async function getApiUrl() {
  return (await authItem.getValue())?.apiUrl ?? DEFAULT_API_URL;
}
export async function getWebUrl() {
  return (await authItem.getValue())?.webUrl ?? DEFAULT_WEB_URL;
}
