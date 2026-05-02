import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const flaggedMessagesTable = pgTable("flagged_messages", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  content: text("content").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type FlaggedMessage = typeof flaggedMessagesTable.$inferSelect;
