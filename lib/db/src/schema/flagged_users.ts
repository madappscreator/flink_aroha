import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const flaggedUsersTable = pgTable("flagged_users", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  violationCount: integer("violation_count").notNull().default(1),
  status: text("status").notNull().default("pending_review"),
  firstFlaggedAt: timestamp("first_flagged_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type FlaggedUser = typeof flaggedUsersTable.$inferSelect;
