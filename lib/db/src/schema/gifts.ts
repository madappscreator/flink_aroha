import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const giftSendsTable = pgTable("gift_sends", {
  id: serial("id").primaryKey(),
  senderUid: text("sender_uid").notNull(),
  receiverUid: text("receiver_uid").notNull(),
  giftKey: text("gift_key").notNull(),
  giftName: text("gift_name").notNull(),
  coinCost: integer("coin_cost").notNull(),
  coinsCredited: integer("coins_credited").notNull(),
  context: text("context").notNull().default("chat"),
  callId: integer("call_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type GiftSend = typeof giftSendsTable.$inferSelect;
