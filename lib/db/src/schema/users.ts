import {
  pgTable,
  text,
  serial,
  integer,
  boolean,
  timestamp,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  firebaseUid: text("firebase_uid").notNull().unique(),
  displayName: text("display_name").notNull(),
  email: text("email").notNull(),
  gender: text("gender").notNull().default("other"),
  age: integer("age"),
  bio: text("bio"),
  photoUrl: text("photo_url"),
  location: text("location"),
  interests: text("interests").array().notNull().default([]),
  isOnline: boolean("is_online").notNull().default(false),
  coinBalance: integer("coin_balance").notNull().default(0),
  callRatePerMinute: integer("call_rate_per_minute").notNull().default(45),
  level: integer("level").notNull().default(1),
  totalCalls: integer("total_calls").notNull().default(0),
  loginStreak: integer("login_streak").notNull().default(0),
  lastClaimDate: text("last_claim_date"),
  lastRandomCardDate: text("last_random_card_date"),
  randomCallCards: integer("random_call_cards").notNull().default(0),
  videoCallCards: integer("video_call_cards").notNull().default(0),
  referralCode: text("referral_code"),
  referredBy: text("referred_by"),
  emailVerified: boolean("email_verified").notNull().default(false),
  suspended: boolean("suspended").notNull().default(false),
  avgRating: doublePrecision("avg_rating").notNull().default(0),
  ratingCount: integer("rating_count").notNull().default(0),
  walletFrozen: boolean("wallet_frozen").notNull().default(false),
  chargebackCount: integer("chargeback_count").notNull().default(0),
  hasEverPurchased: boolean("has_ever_purchased").notNull().default(false),
  streakDiscountPct: integer("streak_discount_pct").notNull().default(0),
  lastSeen: timestamp("last_seen", { withTimezone: true }),
  hasCompletedFirstAction: boolean("has_completed_first_action")
    .notNull()
    .default(false),
  flagged: boolean("flagged").notNull().default(false),
  acceptGuestCalls: boolean("accept_guest_calls").notNull().default(true),
  razorpayFundAccountId: text("razorpay_fund_account_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;

export function effectiveCallRate(level: number): number {
  return 35 + Math.max(1, level) * 10;
}
