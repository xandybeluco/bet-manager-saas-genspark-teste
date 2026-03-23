import { decimal, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// Casas de Apostas (Bookmakers)
export const bookmakers = mysqlTable("bookmakers", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  balance: decimal("balance", { precision: 12, scale: 2 }).default("0").notNull(),
  totalDeposited: decimal("totalDeposited", { precision: 12, scale: 2 }).default("0").notNull(),
  totalWithdrawn: decimal("totalWithdrawn", { precision: 12, scale: 2 }).default("0").notNull(),
  totalProfit: decimal("totalProfit", { precision: 12, scale: 2 }).default("0").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Bookmaker = typeof bookmakers.$inferSelect;
export type InsertBookmaker = typeof bookmakers.$inferInsert;

// Operações (Operations)
export const operations = mysqlTable("operations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  date: timestamp("date").notNull(),
  eventName: varchar("eventName", { length: 255 }).notNull(),
  sport: varchar("sport", { length: 100 }).notNull(),
  operationType: mysqlEnum("operationType", ["simple_bet", "double_attempt", "arbitrage", "odds_boost", "freebet", "freebet_extraction"]).notNull(),
  totalStake: decimal("totalStake", { precision: 12, scale: 2 }).default("0").notNull(),
  totalReturn: decimal("totalReturn", { precision: 12, scale: 2 }).default("0").notNull(),
  profit: decimal("profit", { precision: 12, scale: 2 }).default("0").notNull(),
  roi: decimal("roi", { precision: 8, scale: 4 }).default("0").notNull(),
  result: mysqlEnum("result", ["pending", "green", "red", "cashout", "cancelled"]).default("pending").notNull(),
  cashoutProfit: decimal("cashoutProfit", { precision: 12, scale: 2 }),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Operation = typeof operations.$inferSelect;
export type InsertOperation = typeof operations.$inferInsert;

// Apostas (Bets)
export const bets = mysqlTable("bets", {
  id: int("id").autoincrement().primaryKey(),
  operationId: int("operationId").notNull(),
  bookmakerId: int("bookmakerId").notNull(),
  odds: decimal("odds", { precision: 8, scale: 4 }).notNull(),
  stake: decimal("stake", { precision: 12, scale: 2 }).notNull(),
  betType: mysqlEnum("betType", ["back", "lay"]).notNull(),
  isExchangeBet: int("isExchangeBet").default(0).notNull(),
  exchangeCommission: decimal("exchangeCommission", { precision: 5, scale: 2 }).default("4.5").notNull(),
  isFreebet: int("isFreebet").default(0).notNull(),
  boostType: mysqlEnum("boostType", ["none", "25", "30", "50"]).default("none").notNull(),
  finalOdds: decimal("finalOdds", { precision: 8, scale: 4 }).notNull(),
  liability: decimal("liability", { precision: 12, scale: 2 }).default("0").notNull(),
  profit: decimal("profit", { precision: 12, scale: 2 }).default("0").notNull(),
  result: mysqlEnum("result", ["pending", "green", "red", "cashout", "cancelled"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Bet = typeof bets.$inferSelect;
export type InsertBet = typeof bets.$inferInsert;

// Movimentações de Banca (Bankroll Movements)
export const movements = mysqlTable("movements", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  bookmakerId: int("bookmakerId").notNull(),
  movementType: mysqlEnum("movementType", ["deposit", "withdrawal", "transfer"]).notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  targetBookmakerId: int("targetBookmakerId"),
  date: timestamp("date").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Movement = typeof movements.$inferSelect;
export type InsertMovement = typeof movements.$inferInsert;

// Relations
export const bookmakersRelations = relations(bookmakers, ({ many }) => ({
  bets: many(bets),
  movements: many(movements),
}));

export const operationsRelations = relations(operations, ({ many }) => ({
  bets: many(bets),
}));

export const betsRelations = relations(bets, ({ one }) => ({
  operation: one(operations, {
    fields: [bets.operationId],
    references: [operations.id],
  }),
  bookmaker: one(bookmakers, {
    fields: [bets.bookmakerId],
    references: [bookmakers.id],
  }),
}));

export const movementsRelations = relations(movements, ({ one }) => ({
  bookmaker: one(bookmakers, {
    fields: [movements.bookmakerId],
    references: [bookmakers.id],
  }),
  targetBookmaker: one(bookmakers, {
    fields: [movements.targetBookmakerId],
    references: [bookmakers.id],
  }),
}));