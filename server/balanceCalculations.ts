import { eq, and } from "drizzle-orm";
import { getDb } from "./db";
import { bookmakers, bets, movements } from "../drizzle/schema";

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function getBetResult(bet: any) {
  return String(bet.result || "pending").toLowerCase();
}

function getBetType(bet: any): "back" | "lay" {
  const raw = String(
    bet.betType ??
      bet.bet_type ??
      bet.exchangeSide ??
      bet.exchange_side ??
      bet.side ??
      "back"
  ).toLowerCase();

  if (
    raw === "lay" ||
    raw.includes("lay") ||
    raw.includes("contra") ||
    raw === "exchange_lay"
  ) {
    return "lay";
  }

  return "back";
}

function isExchangeBet(bet: any) {
  return Boolean(bet.isExchangeBet ?? bet.isExchange ?? bet.is_exchange);
}

function isFreebetBet(bet: any) {
  return Boolean(
    bet.isFreebet ??
      bet.is_freebet ??
      bet.isFreebetExtraction ??
      bet.is_freebet_extraction
  );
}

function getStake(bet: any) {
  return toNumber(bet.stake);
}

function getOdds(bet: any) {
  return toNumber(bet.odds);
}

function getLiability(bet: any) {
  const explicitLiability = toNumber(
    bet.liability ?? bet.liability_amount,
    Number.NaN
  );

  if (Number.isFinite(explicitLiability)) {
    return explicitLiability;
  }

  const betType = getBetType(bet);
  if (betType !== "lay") return 0;

  const stake = getStake(bet);
  const odds = getOdds(bet);

  return stake > 0 && odds > 1 ? stake * (odds - 1) : 0;
}

function getExchangeCommission(bet: any) {
  return toNumber(
    bet.exchangeCommission ?? bet.exchange_commission,
    4.5
  );
}

function getNetProfit(bet: any) {
  const value = toNumber(bet.netProfit ?? bet.net_profit, Number.NaN);
  return Number.isFinite(value) ? value : null;
}

function getGrossReturn(bet: any) {
  const value = toNumber(bet.grossReturn ?? bet.gross_return, Number.NaN);
  return Number.isFinite(value) ? value : null;
}

/**
 * Calculate the balance impact of a single bet based on bet result
 * stakeImpact:
 * - pending back: subtract stake
 * - pending lay: subtract liability
 * - cancelled back: return stake
 * - cancelled lay: return liability
 *
 * profitImpact:
 * - green: add net profit
 * - red: 0 (loss already represented by pending exposure)
 * - cashout: add informed net profit if available
 */
export function calculateBetImpact(bet: any) {
  let stakeImpact = 0;
  let profitImpact = 0;

  const betResult = getBetResult(bet);
  const betType = getBetType(bet);
  const isFreebet = isFreebetBet(bet);
  const stake = getStake(bet);
  const liability = getLiability(bet);
  const netProfit = getNetProfit(bet);
  const grossReturn = getGrossReturn(bet);

  if (betResult === "pending") {
    if (betType === "back") {
      if (!isFreebet) {
        stakeImpact = -stake;
      }
    } else if (betType === "lay") {
      stakeImpact = -liability;
    }
  } else if (betResult === "green") {
    if (netProfit !== null) {
      profitImpact = netProfit;
    } else if (betType === "lay") {
      const commission = getExchangeCommission(bet) / 100;
      profitImpact = stake * (1 - commission);
    } else {
      const profit = Math.max(0, (grossReturn ?? 0) - stake);
      if (isExchangeBet(bet) && profit > 0) {
        const commission = getExchangeCommission(bet);
        profitImpact = profit * (1 - commission / 100);
      } else {
        profitImpact = profit;
      }
    }
  } else if (betResult === "red") {
    profitImpact = 0;
  } else if (betResult === "cashout") {
    if (netProfit !== null) {
      profitImpact = netProfit;
    } else if (grossReturn !== null) {
      profitImpact = betType === "lay" ? grossReturn - liability : grossReturn - stake;
    } else {
      profitImpact = 0;
    }
  } else if (betResult === "cancelled") {
    if (betType === "back") {
      if (!isFreebet) {
        stakeImpact = stake;
      }
    } else if (betType === "lay") {
      stakeImpact = liability;
    }
  }

  return { stakeImpact, profitImpact };
}

/**
 * Recalculate balance for a specific bookmaker from scratch
 */
export async function recalculateBookmakerBalance(userId: number, bookmakerId: number) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const bookmakerMovements = await db
    .select()
    .from(movements)
    .where(and(eq(movements.userId, userId), eq(movements.bookmakerId, bookmakerId)));

  let balance = 0;
  let totalDeposited = 0;
  let totalWithdrawn = 0;

  for (const movement of bookmakerMovements) {
    const amount = toNumber(movement.amount);

    if (movement.movementType === "deposit") {
      balance += amount;
      totalDeposited += amount;
    } else if (movement.movementType === "withdrawal") {
      balance -= amount;
      totalWithdrawn += amount;
    } else if (movement.movementType === "transfer") {
      balance -= amount;
    }
  }

  const bookmakerBets = await db
    .select()
    .from(bets)
    .where(eq(bets.bookmakerId, bookmakerId));

  let totalProfit = 0;

  for (const bet of bookmakerBets) {
    const { stakeImpact, profitImpact } = calculateBetImpact(bet);

    balance += stakeImpact;

    const betResult = getBetResult(bet);
    if (betResult === "green") {
      balance += profitImpact;
      totalProfit += profitImpact;
    } else if (betResult === "red") {
      const betType = getBetType(bet);
      const isFreebet = isFreebetBet(bet);

      if (!isFreebet) {
        totalProfit -= betType === "lay" ? getLiability(bet) : getStake(bet);
      }
    } else if (betResult === "cashout") {
      balance += profitImpact;
      totalProfit += profitImpact;
    }
  }

  await db
    .update(bookmakers)
    .set({
      balance: balance.toString(),
      totalDeposited: totalDeposited.toString(),
      totalWithdrawn: totalWithdrawn.toString(),
      totalProfit: totalProfit.toString(),
    })
    .where(eq(bookmakers.id, bookmakerId));

  return { balance, totalDeposited, totalWithdrawn, totalProfit };
}

/**
 * Recalculate all balances for a user
 */
export async function recalculateAllBalances(userId: number) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const userBookmakers = await db
    .select()
    .from(bookmakers)
    .where(eq(bookmakers.userId, userId));

  const results = [];
  for (const bookmaker of userBookmakers) {
    const result = await recalculateBookmakerBalance(userId, bookmaker.id);
    results.push({ bookmakerId: bookmaker.id, ...result });
  }

  return results;
}

/**
 * Update balance when a bet is created or updated
 */
export async function updateBalanceForBet(
  userId: number,
  bookmakerId: number,
  operationId: number
) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await recalculateBookmakerBalance(userId, bookmakerId);
}

/**
 * Update balance when a movement is created or updated
 */
export async function updateBalanceForMovement(
  userId: number,
  bookmakerId: number,
  targetBookmakerId?: number
) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await recalculateBookmakerBalance(userId, bookmakerId);

  if (targetBookmakerId) {
    await recalculateBookmakerBalance(userId, targetBookmakerId);
  }
}
