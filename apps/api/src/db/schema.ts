import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { MeetingNotes } from "../lib/notes-schema.js";
import { user } from "./auth-schema.js";

export * from "./auth-schema.js";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const meetingStatus = pgEnum("meeting_status", [
  "recording",
  "uploading",
  "queued",
  "transcribing",
  "structuring",
  "ready",
  "failed",
]);

export type Participant = { name: string };

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    meetCode: text("meet_code"),
    title: text("title").notNull(),
    status: meetingStatus("status").notNull().default("recording"),
    error: text("error"),
    participants: jsonb("participants").$type<Participant[]>().notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("meetings_user_started_idx").on(t.userId, t.startedAt.desc(), t.id)],
);

export const recordings = pgTable("recordings", {
  meetingId: uuid("meeting_id")
    .primaryKey()
    .references(() => meetings.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
});

/** Recording time each user has spent; survives meeting deletion. */
export const transcriptionUsage = pgTable("transcription_usage", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  usedMs: bigint("used_ms", { mode: "number" }).notNull().default(0),
});

/** Users' own AssemblyAI keys, encrypted. See services/own-key.ts. */
export const assemblyaiKeys = pgTable("assemblyai_keys", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  encrypted: text("encrypted").notNull(),
});

export const transcripts = pgTable(
  "transcripts",
  {
    meetingId: uuid("meeting_id")
      .primaryKey()
      .references(() => meetings.id, { onDelete: "cascade" }),
    assemblyaiId: text("assemblyai_id").notNull().unique(),
    language: text("language"),
    confidence: real("confidence"),
    speechModel: text("speech_model"),
    /** Time taken from the user's allowance; null when unlimited or refunded. */
    reservedMs: integer("reserved_ms"),
    /** Made with the user's own AssemblyAI key, so only that key can read it. */
    ownKey: boolean("own_key").notNull().default(false),
    text: text("text"),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`to_tsvector('english', coalesce(text, ''))`,
    ),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("transcripts_search_idx").using("gin", t.searchVector)],
);

export const utterances = pgTable(
  "utterances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    speakerLabel: text("speaker_label").notNull(),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
    confidence: real("confidence"),
  },
  (t) => [index("utterances_meeting_seq_idx").on(t.meetingId, t.seq)],
);

export const speakers = pgTable(
  "speakers",
  {
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    displayName: text("display_name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.meetingId, t.label] })],
);

export const meetingNotes = pgTable("meeting_notes", {
  meetingId: uuid("meeting_id")
    .primaryKey()
    .references(() => meetings.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<MeetingNotes>().notNull(),
  model: text("model").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
