import { describe, expect, it } from "vitest";
import { assembleRecording, deleteChunks, getChunks, putChunk } from "./chunk-store";

describe("chunk store", () => {
  it("assembles chunks in order and deletes them per meeting", async () => {
    await putChunk({ meetingId: "m1", seq: 1, blob: new Blob(["world"]) });
    await putChunk({ meetingId: "m1", seq: 0, blob: new Blob(["hello "]) });
    await putChunk({ meetingId: "m2", seq: 0, blob: new Blob(["other"]) });

    const blob = await assembleRecording("m1", "audio/webm");
    expect(blob?.type).toBe("audio/webm");
    expect(await blob?.text()).toBe("hello world");

    await deleteChunks("m1");
    expect(await getChunks("m1")).toHaveLength(0);
    expect(await getChunks("m2")).toHaveLength(1);
    expect(await assembleRecording("m1", "audio/webm")).toBeNull();
  });
});
