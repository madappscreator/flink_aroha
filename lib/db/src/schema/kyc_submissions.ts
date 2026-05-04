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
  // Penny drop fields
  pennyDropRef:      text("penny_drop_ref"),            // Razorpay payout ID (pout_xxxxx)
  pennyDropError:    text("penny_drop_error"),          // failure description from webhook
  fundAccountId:     text("fund_account_id"),           // Razorpay fund account ID (fa_xxxxx)
  submittedAt:       timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt:        timestamp("reviewed_at",  { withTimezone: true }),
  reviewedBy:        text("reviewed_by"),
  verifiedAt:        timestamp("verified_at",  { withTimezone: true }),
  updatedAt:         timestamp("updated_at",   { withTimezone: true }).notNull().defaultNow(),
});

export type KycSubmission = typeof kycSubmissionsTable.$inferSelect;
