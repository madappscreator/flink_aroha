import {
  pgTable,
  text,
  serial,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const callRecordsTable = pgTable("call_records", {
  id: serial("id").primaryKey(),
  callerUid: text("caller_uid").notNull(),
  calleeUid: text("callee_uid").notNull(),
  callerName: text("caller_name").notNull(),
  calleeName: text("callee_name").notNull(),
  callerPhoto: text("caller_photo"),
  calleePhoto: text("callee_photo"),
  channelName: text("channel_name").notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  coinsSpent: integer("coins_spent").notNull().default(0),
  coinsEarned: integer("coins_earned").notNull().default(0),
  status: text("status").notNull().default("active"), // active, ended, missed
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export const insertCallRecordSchema = createInsertSchema(
  callRecordsTable
).omit({ id: true });
export type InsertCallRecord = z.infer<typeof insertCallRecordSchema>;
export type CallRecord = typeof callRecordsTable.$inferSelect;
