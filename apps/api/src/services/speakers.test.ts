import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as schema from "../db/schema.js";
import type { MeetingNotes } from "../lib/notes-schema.js";

const database = drizzle(new PGlite(), { schema });
vi.mock("../db/client.js", () => ({ db: () => database }));
const { renameInNotes, renameSpeaker } = await import("./speakers.js");

const NOTES: MeetingNotes = {
  title: "Launch",
  tldr: "Speaker A and Speaker B agreed to launch.",
  summary: "Speaker A's plan was accepted. Speaker AB is someone else.",
  topics: [{ title: "Plan", summary: "Speaker A explained it.", startMs: 0, endMs: 1 }],
  keyPoints: ["Speaker B is ready"],
  decisions: [{ text: "Launch Monday", speaker: "Speaker A" }],
  actionItems: [
    { id: "ai_1", text: "Send Speaker A the draft", owner: "Speaker B", due: "Friday", done: true },
  ],
  openQuestions: [],
};
let id = "";

beforeAll(async () => {
  await migrate(database, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
});
beforeEach(async () => {
  await database.delete(schema.user);
  await database.insert(schema.user).values({ id: "u", name: "U", email: "u@example.com" });
  const [m] = await database
    .insert(schema.meetings)
    .values({ userId: "u", title: "M", status: "ready", startedAt: new Date() })
    .returning();
  id = m?.id ?? "";
  await database.insert(schema.speakers).values([
    { meetingId: id, label: "A", displayName: "Speaker A" },
    { meetingId: id, label: "B", displayName: "Speaker B" },
  ]);
  await database.insert(schema.meetingNotes).values({ meetingId: id, data: NOTES, model: "x" });
});
const notes = async () =>
  (
    await database.select().from(schema.meetingNotes).where(eq(schema.meetingNotes.meetingId, id))
  )[0]?.data;
const status = async () =>
  (await database.select().from(schema.meetings).where(eq(schema.meetings.id, id)))[0]?.status;

it("puts the name everywhere in the notes and keeps ticked to-dos", async () => {
  await renameSpeaker(id, "A", "Priya");
  await renameSpeaker(id, "B", "Rahul");
  const n = await notes();
  expect(n?.tldr).toBe("Priya and Rahul agreed to launch.");
  expect(n?.summary).toBe("Priya's plan was accepted. Speaker AB is someone else.");
  expect(n?.topics[0]?.summary).toBe("Priya explained it.");
  expect(n?.decisions[0]?.speaker).toBe("Priya");
  expect(n?.actionItems[0]).toMatchObject({
    text: "Send Priya the draft",
    owner: "Rahul",
    done: true,
  });
});

it("lets a name be corrected later", async () => {
  await renameSpeaker(id, "A", "Priya");
  await renameSpeaker(id, "A", "Riya");
  expect((await notes())?.decisions[0]?.speaker).toBe("Riya");
});

it("asks for new notes when two speakers shared the old name", async () => {
  await renameSpeaker(id, "A", "Rahul");
  expect(await renameSpeaker(id, "B", "Rahul")).toMatchObject({ rewrite: false });
  expect(await renameSpeaker(id, "B", "Priya")).toMatchObject({ rewrite: true });
  expect(await status()).toBe("structuring");
});

it("reports an unknown speaker", async () => {
  expect(await renameSpeaker(id, "Z", "Priya")).toBeNull();
});

it("treats symbols in names as plain text", () => {
  const n = renameInNotes({ ...NOTES, tldr: "A.J. (Ops) spoke" }, "A.J. (Ops)", "$& Co");
  expect(n.tldr).toBe("$& Co spoke");
});
