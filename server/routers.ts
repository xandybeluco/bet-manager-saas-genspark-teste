import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  getBookmakersByUserId,
  getBookmakerById,
  getOperationsByUserId,
  getOperationById,
  getBetsByOperationId,
  getMovementsByUserId,
  getMovementsByBookmakerId,
  getDb,
} from "./db";
import {
  bookmakers,
  operations,
  bets,
  movements,
  InsertBookmaker,
  InsertOperation,
  InsertBet,
  InsertMovement,
} from "../drizzle/schema";
import { eq, and, desc, gte, lte, or, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { updateBalanceForBet, updateBalanceForMovement, recalculateAllBalances } from "./balanceCalculations";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // Bookmakers Router
  bookmakers: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return getBookmakersByUserId(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return getBookmakerById(input.id);
      }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          balance: z.string().default("0"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        const result = await db.insert(bookmakers).values({
          userId: ctx.user.id,
          name: input.name,
          balance: input.balance as any,
          totalDeposited: "0" as any,
          totalWithdrawn: "0" as any,
        });

        return result;
      }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          name: z.string().min(1).optional(),
          balance: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        const updateData: any = {};
        if (input.name) updateData.name = input.name;
        if (input.balance) updateData.balance = input.balance;

        await db.update(bookmakers).set(updateData).where(eq(bookmakers.id, input.id));
        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        await db.delete(bookmakers).where(eq(bookmakers.id, input.id));
        return { success: true };
      }),
  }),

  // Operations Router
  operations: router({
    list: protectedProcedure
      .input(
        z.object({
          startDate: z.date().optional(),
          endDate: z.date().optional(),
          bookmakerId: z.number().optional(),
          operationType: z.string().optional(),
          result: z.string().optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) return [];

        const conditions = [eq(operations.userId, ctx.user.id)];

        if (input.startDate) {
          conditions.push(gte(operations.date, input.startDate));
        }
        if (input.endDate) {
          conditions.push(lte(operations.date, input.endDate));
        }
        if (input.operationType) {
          conditions.push(eq(operations.operationType, input.operationType as any));
        }
        if (input.result) {
          conditions.push(eq(operations.result, input.result as any));
        }

        return db
          .select()
          .from(operations)
          .where(and(...conditions))
          .orderBy(desc(operations.date));
      }),

    get: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const operation = await getOperationById(input.id);
        if (!operation) return null;

        const operationBets = await getBetsByOperationId(input.id);
        return { ...operation, bets: operationBets };
      }),

    create: protectedProcedure
      .input(
        z.object({
          date: z.date(),
          eventName: z.string().min(1),
          sport: z.string().min(1),
          operationType: z.enum(["simple_bet", "double_attempt", "arbitrage", "odds_boost", "freebet", "freebet_extraction"]),
          bets: z.array(
            z.object({
              bookmakerId: z.number(),
              odds: z.string(),
              stake: z.string(),
              betType: z.enum(["back", "lay"]),
              isExchangeBet: z.boolean().default(false),
              exchangeCommission: z.string().default("4.5"),
              isFreebet: z.boolean().default(false),
              boostType: z.enum(["none", "25", "30", "50"]).default("none"),
            })
          ),
          result: z.enum(["pending", "green", "red", "cashout", "cancelled"]).default("pending"),
          cashoutProfit: z.string().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        let totalStake = 0;
        let totalReturn = 0;
        let totalProfit = 0;

        const betsData = input.bets.map((bet) => {
          const stake = parseFloat(bet.stake);
          const odds = parseFloat(bet.odds);
          const boostPercentages: Record<string, number> = { none: 0, "25": 0.25, "30": 0.30, "50": 0.50 };
          const boost = boostPercentages[bet.boostType] || 0;
          const finalOdds = odds * (1 + boost);

          totalStake += stake;

          let profit = 0;
          let liability = 0;

          if (bet.betType === "lay") {
            liability = (finalOdds - 1) * stake;
            profit = stake;
          } else {
            profit = (finalOdds - 1) * stake;
            totalReturn += finalOdds * stake;
          }

          if (bet.isExchangeBet && profit > 0) {
            const commission = parseFloat(bet.exchangeCommission);
            profit = profit * (1 - commission / 100);
          }

          if (!bet.isFreebet) {
            totalProfit += profit;
          }

          return {
            bookmakerId: bet.bookmakerId,
            odds: bet.odds as any,
            stake: bet.stake as any,
            betType: bet.betType,
            isExchangeBet: bet.isExchangeBet ? 1 : 0,
            exchangeCommission: bet.exchangeCommission as any,
            isFreebet: bet.isFreebet ? 1 : 0,
            boostType: bet.boostType as any,
            finalOdds: finalOdds.toString() as any,
            liability: liability.toString() as any,
            profit: profit.toString() as any,
          };
        });

        const roi = totalStake > 0 ? (totalProfit / totalStake) * 100 : 0;

        await db.insert(operations).values({
          userId: ctx.user.id,
          date: input.date,
          eventName: input.eventName,
          sport: input.sport,
          operationType: input.operationType as any,
          totalStake: totalStake.toString() as any,
          totalReturn: totalReturn.toString() as any,
          profit: totalProfit.toString() as any,
          roi: roi.toString() as any,
          result: input.result as any,
          cashoutProfit: input.cashoutProfit as any,
          notes: input.notes,
        });

        const insertedOps = await db
          .select()
          .from(operations)
          .where(eq(operations.userId, ctx.user.id))
          .orderBy(desc(operations.id))
          .limit(1);

        const operationId = insertedOps[0]?.id;
        if (!operationId) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to get operation ID' });

        for (const bet of betsData) {
          await db.insert(bets).values({
            operationId: operationId as any,
            bookmakerId: bet.bookmakerId as any,
            odds: bet.odds as any,
            stake: bet.stake as any,
            betType: bet.betType as any,
            isExchangeBet: bet.isExchangeBet as any,
            exchangeCommission: bet.exchangeCommission as any,
            isFreebet: bet.isFreebet as any,
            boostType: bet.boostType as any,
            finalOdds: bet.finalOdds as any,
            liability: bet.liability as any,
            profit: bet.profit as any,
          });
        }

        // Update balances for all bookmakers involved in this operation
        for (const bet of betsData) {
          await updateBalanceForBet(ctx.user.id, bet.bookmakerId, operationId);
        }

        return { success: true, operationId };
      }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          result: z.enum(["pending", "green", "red", "cashout", "cancelled"]).optional(),
          cashoutProfit: z.string().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        const updateData: any = {};
        if (input.result) updateData.result = input.result;
        if (input.cashoutProfit !== undefined) updateData.cashoutProfit = input.cashoutProfit;
        if (input.notes !== undefined) updateData.notes = input.notes;

        await db.update(operations).set(updateData).where(eq(operations.id, input.id));

        // Recalculate balances for all bookmakers involved in this operation
        const operationBets = await getBetsByOperationId(input.id);
        const bookmakersSet = new Set(operationBets.map((b) => b.bookmakerId));
        const bookmakersInvolved = Array.from(bookmakersSet);
        for (const bookmakerId of bookmakersInvolved) {
          await updateBalanceForBet(ctx.user.id, bookmakerId, input.id);
        }

        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        // Get bets before deleting to recalculate balances
        const operationBets = await getBetsByOperationId(input.id);
        const bookmakersSet = new Set(operationBets.map((b) => b.bookmakerId));
        const bookmakersInvolved = Array.from(bookmakersSet);

        await db.delete(bets).where(eq(bets.operationId, input.id));
        await db.delete(operations).where(eq(operations.id, input.id));

        // Recalculate balances for all bookmakers involved
        for (const bookmakerId of bookmakersInvolved) {
          await updateBalanceForBet(ctx.user.id, bookmakerId, input.id);
        }

        return { success: true };
      }),

    getBetsWithOperations: protectedProcedure
      .query(async ({ ctx }) => {
        const db = await getDb();
        if (!db) return [];

        const userOperations = await db
          .select({ id: operations.id })
          .from(operations)
          .where(eq(operations.userId, ctx.user.id));

        const operationIds = userOperations.map((op) => op.id);
        if (operationIds.length === 0) return [];

        return db
          .select()
          .from(bets)
          .where(
            operationIds.length > 0
              ? inArray(bets.operationId, operationIds)
              : eq(bets.operationId, -1)
          );
      }),

    updateBetResult: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          result: z.enum(["pending", "green", "red", "cashout", "cancelled"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        const bet = await db.select().from(bets).where(eq(bets.id, input.id)).limit(1);
        if (!bet || bet.length === 0) throw new Error("Bet not found");

        const betData = bet[0];

        await db
          .update(bets)
          .set({ result: input.result as any })
          .where(eq(bets.id, input.id));

        await updateBalanceForBet(ctx.user.id, betData.bookmakerId, betData.operationId);

        return { success: true };
      }),
  }),

  // Movements Router
  movements: router({
    list: protectedProcedure
      .input(
        z.object({
          startDate: z.date().optional(),
          endDate: z.date().optional(),
          bookmakerId: z.number().optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) return [];

        const conditions = [eq(movements.userId, ctx.user.id)];

        if (input.startDate) {
          conditions.push(gte(movements.date, input.startDate));
        }
        if (input.endDate) {
          conditions.push(lte(movements.date, input.endDate));
        }
        if (input.bookmakerId) {
          conditions.push(eq(movements.bookmakerId, input.bookmakerId));
        }

        return db
          .select()
          .from(movements)
          .where(and(...conditions))
          .orderBy(desc(movements.date));
      }),

    create: protectedProcedure
      .input(
        z.object({
          bookmakerId: z.number(),
          movementType: z.enum(["deposit", "withdrawal", "transfer"]),
          amount: z.string(),
          targetBookmakerId: z.number().optional(),
          date: z.date(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        const bookmaker = await getBookmakerById(input.bookmakerId);
        if (!bookmaker) throw new Error("Bookmaker not found");

        const amount = parseFloat(input.amount);
        let newBalance = parseFloat(bookmaker.balance.toString());

        if (input.movementType === "deposit") {
          newBalance += amount;
          await db
            .update(bookmakers)
            .set({
              balance: newBalance.toString() as any,
              totalDeposited: (parseFloat(bookmaker.totalDeposited.toString()) + amount).toString() as any,
            })
            .where(eq(bookmakers.id, input.bookmakerId));
        } else if (input.movementType === "withdrawal") {
          newBalance -= amount;
          await db
            .update(bookmakers)
            .set({
              balance: newBalance.toString() as any,
              totalWithdrawn: (parseFloat(bookmaker.totalWithdrawn.toString()) + amount).toString() as any,
            })
            .where(eq(bookmakers.id, input.bookmakerId));
        } else if (input.movementType === "transfer" && input.targetBookmakerId) {
          newBalance -= amount;
          await db
            .update(bookmakers)
            .set({ balance: newBalance.toString() as any })
            .where(eq(bookmakers.id, input.bookmakerId));

          const targetBookmaker = await getBookmakerById(input.targetBookmakerId);
          if (!targetBookmaker) throw new Error("Target bookmaker not found");

          const targetNewBalance = parseFloat(targetBookmaker.balance.toString()) + amount;
          await db
            .update(bookmakers)
            .set({ balance: targetNewBalance.toString() as any })
            .where(eq(bookmakers.id, input.targetBookmakerId));
        }

        await db.insert(movements).values({
          userId: ctx.user.id,
          bookmakerId: input.bookmakerId,
          movementType: input.movementType,
          amount: input.amount as any,
          targetBookmakerId: input.targetBookmakerId,
          date: input.date,
          notes: input.notes,
        });

        // Recalculate balances
        await updateBalanceForMovement(ctx.user.id, input.bookmakerId, input.targetBookmakerId);

        return { success: true };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database not available");

        // Get movement before deleting to recalculate balances
        const movement = await db.select().from(movements).where(eq(movements.id, input.id)).limit(1);
        if (movement.length > 0) {
          const targetId = movement[0].targetBookmakerId || undefined;
          await updateBalanceForMovement(ctx.user.id, movement[0].bookmakerId, targetId);
        }

        await db.delete(movements).where(eq(movements.id, input.id));
        return { success: true };
      }),
  }),

  // Recalculate Router
  recalculate: router({
    allBalances: protectedProcedure.mutation(async ({ ctx }) => {
      const results = await recalculateAllBalances(ctx.user.id);
      return { success: true, results };
    }),
  }),

  // Dashboard Router
  dashboard: router({
    stats: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return null;

      const allOperations = await getOperationsByUserId(ctx.user.id);
      const allBookmakers = await getBookmakersByUserId(ctx.user.id);

      // Get all bets for user's operations
      const operationIds = allOperations.map((op) => op.id);
      const allBets = operationIds.length > 0
        ? await db.select().from(bets).where(inArray(bets.operationId, operationIds))
        : [];

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);

      const monthAgo = new Date(today);
      monthAgo.setMonth(monthAgo.getMonth() - 1);

      // Calculate profit from bets with green result
      const calculateProfitFromBets = (operationIds: number[]) => {
        return allBets
          .filter((bet) => operationIds.includes(bet.operationId) && bet.result === "green")
          .reduce((sum, bet) => {
            let profit = parseFloat(bet.profit.toString());
            if (bet.isExchangeBet && profit > 0) {
              const commission = parseFloat(bet.exchangeCommission.toString()) || 4.5;
              profit = profit * (1 - commission / 100);
            }
            return sum + profit;
          }, 0);
      };

      const todayOps = allOperations.filter((op) => {
        const opDate = new Date(op.date);
        opDate.setHours(0, 0, 0, 0);
        return opDate.getTime() === today.getTime();
      });

      const weekOps = allOperations.filter((op) => {
        const opDate = new Date(op.date);
        return opDate >= weekAgo;
      });

      const monthOps = allOperations.filter((op) => {
        const opDate = new Date(op.date);
        return opDate >= monthAgo;
      });

      const totalBankroll = allBookmakers.reduce((sum, bm) => sum + parseFloat(bm.balance.toString()), 0);
      const profitToday = calculateProfitFromBets(todayOps.map((op) => op.id));
      const profitWeek = calculateProfitFromBets(weekOps.map((op) => op.id));
      const profitMonth = calculateProfitFromBets(monthOps.map((op) => op.id));
      const totalProfit = calculateProfitFromBets(allOperations.map((op) => op.id));

      const totalStake = allBets.reduce((sum, bet) => sum + parseFloat(bet.stake.toString()), 0);
      // Only count stakes from non-freebet bets
      const totalStakeForRoi = allBets
        .filter((bet) => bet.betType === "back" && !bet.isFreebet)
        .reduce((sum, bet) => sum + parseFloat(bet.stake.toString()), 0);
      const roi = totalStakeForRoi > 0 ? (totalProfit / totalStakeForRoi) * 100 : 0;

      return {
        totalBankroll,
        profitToday,
        profitWeek,
        profitMonth,
        totalProfit,
        roi,
        operationsCount: allOperations.length,
        bookmakersCount: allBookmakers.length,
      };
    }),

    recentOperations: protectedProcedure
      .input(z.object({ limit: z.number().default(10) }))
      .query(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) return [];

        const result = await db
          .select()
          .from(operations)
          .where(eq(operations.userId, ctx.user.id))
          .orderBy(desc(operations.date))
          .limit(input.limit);

        return result;
      }),

    performanceChart: protectedProcedure
      .input(
        z.object({
          days: z.number().default(30),
        })
      )
      .query(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) return [];

        const allOperations = await getOperationsByUserId(ctx.user.id);

        const chartData: Record<string, { profit: number; operations: number }> = {};

        for (let i = input.days - 1; i >= 0; i--) {
          const date = new Date();
          date.setDate(date.getDate() - i);
          date.setHours(0, 0, 0, 0);
          const dateStr = date.toISOString().split("T")[0];

          chartData[dateStr] = { profit: 0, operations: 0 };
        }

        allOperations.forEach((op) => {
          const opDate = new Date(op.date);
          opDate.setHours(0, 0, 0, 0);
          const dateStr = opDate.toISOString().split("T")[0];

          if (chartData[dateStr]) {
            chartData[dateStr].profit += parseFloat(op.profit.toString());
            chartData[dateStr].operations += 1;
          }
        });

        return Object.entries(chartData).map(([date, data]) => ({
          date,
          ...data,
        }));
      }),
  }),
});

export type AppRouter = typeof appRouter;
