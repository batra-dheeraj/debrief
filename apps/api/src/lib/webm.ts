/** Enough to hold the last cluster of a recording, which spans 33 seconds at most. */
export const WEBM_END_BYTES = 1024 * 1024;

const CLUSTER = [0x1f, 0x43, 0xb6, 0x75];
const TIMECODE = 0xe7;
const SIMPLE_BLOCK = 0xa3;

/** Reads the size at `at`: its first byte says how many bytes the number takes. */
function readSize(bytes: Uint8Array, at: number) {
  const first = bytes[at];
  if (!first) return null;
  const length = Math.clz32(first) - 23;
  if (at + length > bytes.length) return null;
  let value = first & (0xff >> length);
  for (let i = 1; i < length; i++) value = value * 256 + (bytes[at + i] ?? 0);
  return { value, next: at + length };
}

/** The time of the last block in the cluster whose contents lie between `at` and `end`. */
function lastBlockMs(bytes: Uint8Array, at: number, end: number): number | null {
  let clusterMs: number | null = null;
  let last: number | null = null;
  for (let pos = at; pos < Math.min(end, bytes.length); ) {
    const id = bytes[pos];
    const size = readSize(bytes, pos + 1);
    if (!size) break;
    const { value, next } = size;
    if (id === TIMECODE && value <= 8) {
      clusterMs = 0;
      for (let i = 0; i < value; i++) clusterMs = clusterMs * 256 + (bytes[next + i] ?? 0);
    } else if (id === SIMPLE_BLOCK && clusterMs !== null && next + 3 <= bytes.length) {
      // Track number (one byte), then the time since the cluster began.
      last = clusterMs + (((bytes[next + 1] ?? 0) << 8) | (bytes[next + 2] ?? 0));
    } else if (clusterMs === null) {
      return null; // A cluster starts with its time, so this wasn't one.
    }
    pos = next + value;
  }
  return last;
}

/**
 * How long a recording is, from the end of its file. Chrome's recorder doesn't write the length
 * anywhere, but every block of audio has a time. Null when it can't be told.
 */
export function webmDurationMs(end: Uint8Array): number | null {
  for (let i = end.length - CLUSTER.length; i >= 0; i--) {
    if (!CLUSTER.every((byte, j) => end[i + j] === byte)) continue;
    const size = readSize(end, i + CLUSTER.length);
    const ms = size && lastBlockMs(end, size.next, size.next + size.value);
    if (ms) return ms;
  }
  return null;
}
