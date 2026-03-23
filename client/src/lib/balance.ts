import type { Bet, Bookmaker, Movement } from './types';
import { getBetExposure, toNumber } from './calculations';

function getBetExposureForBalance(bet: Bet) {
  return getBetExposure({
    stake: toNumber(bet.stake),
    odds: toNumber(bet.odds),
    operationType: bet.operation_type,
    isExchange: Boolean(bet.is_exchange),
    exchangeSide: bet.exchange_side,
    liability: bet.liability,
  });
}

export function calculateBookmakerRealBalance(
  bookmaker: Bookmaker,
  bets: Bet[],
  movements: Movement[],
) {
  const relatedBets = bets.filter(
    (bet) => bet.bookmaker_id === bookmaker.id || bet.bookmaker_name === bookmaker.name,
  );

  const relatedMovements = movements.filter(
    (mv) => mv.bookmaker_id === bookmaker.id || mv.bookmaker_name === bookmaker.name,
  );

  const movementImpact = relatedMovements.reduce((acc, mv) => {
    const amount = toNumber(mv.amount);
    return mv.type === 'withdraw' ? acc - amount : acc + amount;
  }, 0);

  const pendingExposure = relatedBets.reduce((acc, bet) => {
    if (bet.result === 'pending') {
      return acc + getBetExposureForBalance(bet);
    }
    return acc;
  }, 0);

  const settledImpact = relatedBets.reduce((acc, bet) => {
    if (bet.result === 'pending') {
      return acc;
    }

    return acc + toNumber(bet.net_profit);
  }, 0);

  return Number(
    (toNumber(bookmaker.balance) + movementImpact - pendingExposure + settledImpact).toFixed(2),
  );
}