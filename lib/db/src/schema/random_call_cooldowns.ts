import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";

export const randomCallCooldownsTable = pgTable("random_call_cooldowns", {
  id: serial("id").primaryKey(),
  manUid: text("man_uid").notNull().unique(),
  cooldownUntil: timestamp("cooldown_until", { withTimezone: true }),
  cooldownReason: text("cooldown_reason"), // 'post_call' | 'declined_streak'
  declineStreak: integer("decline_streak").notNull().default(0),
  streakStartedAt: timestamp("streak_started_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
