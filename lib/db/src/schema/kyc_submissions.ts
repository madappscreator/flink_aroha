import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";

export const kycSubmissionsTable = pgTable("kyc_submissions", {
  id:                serial("id").primaryKey(),
  userId:            text("user_id").notNull(),
  legalName:         text("legal_name").notNull(),
  panNumber:         text("pan_number").notNull(),      // AES-256-GCM encrypted
  panMasked:         text("pan_masked").notNull(),
  dob:               text("dob").notNull(),             // ISO date "YYYY-MM-DD"
  bankAccountNumber: text("bank_account_number").notNull(), // AES-256-GCM encrypted
  bankAccountMasked: text("bank_account_masked").notNull(),
  bankIfsc:          text("bank_ifsc").notNull(),
  bankName:          text("bank_name"),
  bankBranch:        text("bank_branch"),
  bankCity:          text("bank_city"),
  accountType:       text("account_type").notNull().default("savings"),
  status:            text("status").notNull().default("pending"),
  rejectionReason:   text("rejection_reason"),
  submittedAt:       timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt:        timestamp("reviewed_at",  { withTimezone: true }),
  reviewedBy:        text("reviewed_by"),
  updatedAt:         timestamp("updated_at",   { withTimezone: true }).notNull().defaultNow(),
});

export type KycSubmission = typeof kycSubmissionsTable.$inferSelect;
