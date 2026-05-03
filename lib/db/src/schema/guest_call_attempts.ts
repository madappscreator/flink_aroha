import { pgTable, text, integer, timestamp, index } from "drizzle-orm/pg-core";

export const guestCallAttemptsTable = pgTable(
  "guest_call_attempts",
  {
    ipAddress:       text("ip_address").primaryKey(),
    fingerprintHash: text("fingerprint_hash"),
    lastCallAt:      timestamp("last_call_at", { withTimezone: true }).notNull(),
    callCount:       integer("call_count").notNull().default(0),
  },
  (t) => [index("idx_guest_call_fingerprint").on(t.fingerprintHash)]
);

export type GuestCallAttempt = typeof guestCallAttemptsTable.$inferSelect;
