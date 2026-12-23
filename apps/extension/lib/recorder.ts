import { completeRecording, createRecordingUploadUrl } from "@dictai/api-client";
import { apiClientFor } from "./api";
import { assembleRecording, deleteChunks, putChunk } from "./chunk-store";

export const MIME_TYPE = "audio/webm";
const RECORDER_MIME = "audio/webm;codecs=opus";
const TIMESLICE_MS = 10_000;

type Active = {
  meetingId: string;
  recorder: MediaRecorder;
  ctx: AudioContext;
  streams: MediaStream[];
  seq: number;
  pendingWrites: Promise<unknown>[];
};

let active: Active | null = null;

/** Starts capturing the Meet tab (others' voices) mixed with the user's microphone. */
export async function startRecording(opts: {
  streamId: string;
  meetingId: string;
  captureMic: boolean;
}) {
  if (active) throw new Error("Already recording");
  const tabStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      // Chrome-specific constraints for tab capture.
      mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: opts.streamId },
    } as MediaTrackConstraints,
    video: false,
  });

  let micStream: MediaStream | null = null;
  if (opts.captureMic) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      console.warn("[Debrief] Microphone unavailable, recording tab audio only", err);
    }
  }

  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const tabSource = ctx.createMediaStreamSource(tabStream);
  tabSource.connect(dest);
  // Tab capture mutes the tab for the user; route it back to the speakers.
  tabSource.connect(ctx.destination);
  if (micStream) ctx.createMediaStreamSource(micStream).connect(dest);

  const recorder = new MediaRecorder(dest.stream, {
    mimeType: MediaRecorder.isTypeSupported(RECORDER_MIME) ? RECORDER_MIME : MIME_TYPE,
    audioBitsPerSecond: 64_000,
  });
  const state: Active = {
    meetingId: opts.meetingId,
    recorder,
    ctx,
    streams: [tabStream, ...(micStream ? [micStream] : [])],
    seq: 0,
    pendingWrites: [],
  };
  recorder.ondataavailable = (e) => {
    if (e.data.size === 0) return;
    state.pendingWrites.push(
      putChunk({ meetingId: state.meetingId, seq: state.seq++, blob: e.data }),
    );
  };
  await deleteChunks(opts.meetingId);
  recorder.start(TIMESLICE_MS);
  active = state;
}

export const isRecording = () => active !== null;

/** Stops the recorder and resolves once every chunk is safely in IndexedDB. */
export async function stopRecording(): Promise<string | null> {
  const a = active;
  if (!a) return null;
  active = null;
  await new Promise<void>((resolve) => {
    a.recorder.onstop = () => resolve();
    a.recorder.stop();
  });
  for (const s of a.streams) for (const t of s.getTracks()) t.stop();
  await a.ctx.close();
  await Promise.all(a.pendingWrites);
  return a.meetingId;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  throw last;
}

/** upload-url → PUT to storage → complete. Chunks are deleted only after success. */
export async function uploadRecording(opts: {
  meetingId: string;
  apiUrl: string;
  token: string;
  durationMs?: number;
}) {
  apiClientFor(opts.apiUrl, opts.token);
  const blob = await assembleRecording(opts.meetingId, MIME_TYPE);
  if (!blob) throw new Error("No audio was captured");

  const { data: upload } = await withRetry(() =>
    createRecordingUploadUrl({
      path: { id: opts.meetingId },
      body: { mimeType: MIME_TYPE },
      throwOnError: true,
    }),
  );
  await withRetry(async () => {
    const res = await fetch(upload.uploadUrl, {
      method: upload.method,
      headers: upload.headers,
      body: blob,
    });
    if (!res.ok) throw new Error(`Upload failed with HTTP ${res.status}`);
  });
  await withRetry(() =>
    completeRecording({
      path: { id: opts.meetingId },
      body: { endedAt: new Date().toISOString(), durationMs: opts.durationMs },
      throwOnError: true,
    }),
  );
  await deleteChunks(opts.meetingId);
}
