import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// Phase 1 only: proves the migration pipeline. Real schema is reviewed before Phase 2.
export const schemaInfo = pgTable("schema_info", {
  id: serial("id").primaryKey(),
  note: text("note").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
