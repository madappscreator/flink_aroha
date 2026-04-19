import {
  pgTable,
  text,
  serial,
  integer,
  boolean,
  timestamp,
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
  callRatePerMinute: integer("call_rate_per_minute").notNull().default(10),
  totalCalls: integer("total_calls").notNull().default(0),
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
