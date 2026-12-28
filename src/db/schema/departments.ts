import { integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

export const departments = pgTable("departments", {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    code: varchar("code", { length: 50 }).notNull().unique(),
    name: varchar("name", { length: 255 }).notNull(),
    description: varchar("description", { length: 255 }),
    createAt: timestamp("created_at").defaultNow().notNull(),
    updateAt: timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
});
