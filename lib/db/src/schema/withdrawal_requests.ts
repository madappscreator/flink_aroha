import {
  pgTable,
  text,
  serial,
  integer,
  numeric,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const withdrawalRequestsTable = pgTable("withdrawal_requests", {
  id: serial("id").primaryKey(),
  firebaseUid: text("firebase_uid").notNull(),
  coins: integer("coins").notNull(),
  amountInr: numeric("amount_inr", { precision: 10, scale: 2 }).notNull(),
  upiId: text("upi_id"),
  bankAccount: text("bank_account"),
  status: text("status").notNull().default("pending"), // pending, processing, completed, rejected
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertWithdrawalRequestSchema = createInsertSchema(
  withdrawalRequestsTable
).omit({ id: true, createdAt: true });
export type InsertWithdrawalRequest = z.infer<
  typeof insertWithdrawalRequestSchema
>;
export type WithdrawalRequest = typeof withdrawalRequestsTable.$inferSelect;
