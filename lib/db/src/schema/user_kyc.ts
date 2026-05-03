import { pgTable, text, serial, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userKycTable = pgTable(
  "user_kyc",
  {
    id: serial("id").primaryKey(),
    firebaseUid: text("firebase_uid").notNull(),
    fullName: text("full_name").notNull(),
    bankAccountNumber: text("bank_account_number").notNull(),
    payoutInfo: text("ifsc_code").notNull(),
    payoutEmail: text("upi_id"),
    countryCode: text("pan_number").notNull(),
    status: text("status").notNull().default("pending"), // pending | verified | rejected
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    firebaseUidIdx: uniqueIndex("user_kyc_firebase_uid_idx").on(t.firebaseUid),
  })
);

export const insertUserKycSchema = createInsertSchema(userKycTable).omit({
  id: true,
  status: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUserKyc = z.infer<typeof insertUserKycSchema>;
export type UserKyc = typeof userKycTable.$inferSelect;
