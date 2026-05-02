import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const referralRedemptionsTable = pgTable("referral_redemptions", {
  id: serial("id").primaryKey(),
  referrerUid: text("referrer_uid").notNull(),
  newUserUid: text("new_user_uid").notNull(),
  referralCode: text("referral_code").notNull(),
  rewardPaid: boolean("reward_paid").notNull().default(false),
  referrerReward: integer("referrer_reward").notNull().default(50),
  newUserReward: integer("new_user_reward").notNull().default(20),
  /** Timestamp when both bonuses were credited. Null until then. */
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type ReferralRedemption = typeof referralRedemptionsTable.$inferSelect;
