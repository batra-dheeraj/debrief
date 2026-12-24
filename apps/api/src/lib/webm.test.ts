import { expect, it } from "vitest";
import { webmDurationMs } from "./webm.js";

const CLUSTER = [0x1f, 0x43, 0xb6, 0x75];
const UNKNOWN_SIZE = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const time = (ms: number) => [0xe7, 0x82, ms >> 8, ms & 0xff];
const block = (ms: number) => [0xa3, 0x86, 0x81, ms >> 8, ms & 0xff, 0x80, 0xaa, 0xbb];

it("reads the time of the last sound, as Chrome writes it", () => {
  const file = [
    ...[0x1a, 0x45, 0xdf, 0xa3, 0x80],
    ...[...CLUSTER, ...UNKNOWN_SIZE, ...time(0), ...block(0), ...block(4980)],
    ...[...CLUSTER, ...UNKNOWN_SIZE, ...time(5000), ...block(0), ...block(9000)],
  ];
  expect(webmDurationMs(new Uint8Array(file))).toBe(14_000);
  // Only the end of a long recording is read, so it may start in the middle of a block.
  expect(webmDurationMs(new Uint8Array(file.slice(30)))).toBe(14_000);
});

it("reads clusters that state their size, and a last block that was cut off", () => {
  const body = [...time(2000), ...block(500)];
  const file = [...CLUSTER, 0x80 | body.length, ...body];
  expect(webmDurationMs(new Uint8Array(file))).toBe(2500);
  expect(webmDurationMs(new Uint8Array([...CLUSTER, ...UNKNOWN_SIZE, ...body, 0xa3]))).toBe(2500);
});

it("gives up on anything else", () => {
  expect(webmDurationMs(new Uint8Array())).toBeNull();
  expect(webmDurationMs(new TextEncoder().encode("not a recording"))).toBeNull();
  expect(webmDurationMs(new Uint8Array(CLUSTER))).toBeNull();
});
