import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const dailyRewardsLogTable = pgTable("daily_rewards_log", {
  id: serial("id").primaryKey(),
  firebaseUid: text("firebase_uid").notNull(),
  claimDate: text("claim_date").notNull(),
  streakDay: integer("streak_day").notNull(),
  coinsAwarded: integer("coins_awarded").notNull().default(0),
  videoCardsAwarded: integer("video_cards_awarded").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type DailyRewardLog = typeof dailyRewardsLogTable.$inferSelect;
