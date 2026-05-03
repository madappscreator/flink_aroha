import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";

export const pendingCoinOrdersTable = pgTable("pending_coin_orders", {
  id:               serial("id").primaryKey(),
  razorpayOrderId:  text("razorpay_order_id").notNull().unique(),
  firebaseUid:      text("firebase_uid").notNull(),
  packageId:        text("package_id").notNull(),
  amountCents:      integer("amount_cents").notNull(),
  coinsToCredit:    integer("coins_to_credit").notNull(),
  isFirstPurchase:  text("is_first_purchase").notNull().default("false"),
  status:           text("status").notNull().default("pending"), // pending | completed | failed
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:        timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PendingCoinOrder = typeof pendingCoinOrdersTable.$inferSelect;
