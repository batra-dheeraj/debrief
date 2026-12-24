/**
 * Persists MediaRecorder chunks in IndexedDB so a crash or closed tab doesn't lose a meeting.
 * Keyed by [meetingId, seq].
 */
// The old product name. Renaming it would lose recordings that installed extensions still have to upload.
const DB_NAME = "dictai";
const STORE = "chunks";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: ["meetingId", "seq"] });
      store.createIndex("meetingId", "meetingId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | undefined) {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(req?.result);
        };
        t.onerror = () => reject(t.error);
      }),
  );
}

export type StoredChunk = { meetingId: string; seq: number; blob: Blob };

export function putChunk(chunk: StoredChunk) {
  return tx("readwrite", (s) => s.put(chunk));
}

export async function getChunks(meetingId: string): Promise<StoredChunk[]> {
  const rows =
    (await tx<StoredChunk[]>("readonly", (s) =>
      s.index("meetingId").getAll(IDBKeyRange.only(meetingId)),
    )) ?? [];
  return rows.sort((a, b) => a.seq - b.seq);
}

export async function assembleRecording(meetingId: string, mimeType: string): Promise<Blob | null> {
  const chunks = await getChunks(meetingId);
  if (chunks.length === 0) return null;
  return new Blob(
    chunks.map((c) => c.blob),
    { type: mimeType },
  );
}

export async function deleteChunks(meetingId: string) {
  const chunks = await getChunks(meetingId);
  await tx("readwrite", (s) => {
    for (const c of chunks) s.delete([c.meetingId, c.seq]);
    return undefined;
  });
}
