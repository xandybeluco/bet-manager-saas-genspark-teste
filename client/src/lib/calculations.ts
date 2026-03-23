import type { Bet, BetStatus } from './types';

export type ExchangeSide = 'back' | 'lay';

type BetLike = Partial<Bet> & {
  bet_side?: string | null;
  side?: string | null;
  cashout_value?: number | string | null;
  exposure?: number;
};

export function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Odd aumentada correta:
 * o boost incide sobre o lucro da odd, não sobre a odd inteira.
 *
 * Ex:
 * odd 4.50 com boost 25%
 * lucro base = 4.50 - 1 = 3.50
 * lucro boostado = 3.50 * 1.25 = 4.375
 * odd final = 1 + 4.375 = 5.375
 */
export function getBoostedOdds(odds: number, boostedPercentage: number) {
  const safeOdds = toNumber(odds);
  const safeBoost = toNumber(boostedPercentage);

  if (safeOdds <= 1 || safeBoost <= 0) return safeOdds;

  return Number((1 + (safeOdds - 1) * (1 + safeBoost / 100)).toFixed(4));
}

export function getEffectiveOdds(params: {
  odds: number;
  boostedPercentage?: number;
}) {
  return getBoostedOdds(toNumber(params.odds), toNumber(params.boostedPercentage, 0));
}

export function isFreebetExtraction(operationType?: string | null) {
  return operationType === 'freebet_extraction' || operationType === 'freebet';
}

export function getOperationTypeLabel(type?: string | null) {
  switch (type) {
    case 'simple_bet':
      return 'Simples';
    case 'double_attempt':
      return 'Tentativa de Duplo';
    case 'odds_boost':
      return 'Odd aumentada';
    case 'freebet_extraction':
    case 'freebet':
      return 'Extração de Freebet';
    case 'arbitrage':
      return 'Arbitragem';
    default:
      return type || '—';
  }
}

export function normalizeExchangeSide(value?: string | null): ExchangeSide {
  const raw = String(value || 'back').toLowerCase();

  if (
    raw === 'lay' ||
    raw.includes('lay') ||
    raw.includes('contra') ||
    raw === 'exchange_lay'
  ) {
    return 'lay';
  }

  return 'back';
}

export function applyExchangeCommission(value: number, commissionPercent = 4.5) {
  const commission = Math.max(0, toNumber(commissionPercent)) / 100;
  return Number((value * (1 - commission)).toFixed(2));
}

export function calculateLayLiability(stake: number, odds: number) {
  const safeStake = toNumber(stake);
  const safeOdds = toNumber(odds);

  if (safeStake <= 0 || safeOdds <= 1) return 0;

  return Number((safeStake * (safeOdds - 1)).toFixed(2));
}

/**
 * Para exchange BACK:
 * comissão cai sobre o lucro, não sobre o retorno total.
 *
 * Ex:
 * stake 100, odd 2.00 => retorno bruto 200, lucro 100
 * comissão 4.5% => lucro líquido 95.5
 * retorno líquido final = 195.5
 */
export function applyExchangeCommissionToReturn(
  grossReturn: number,
  stake: number,
  commissionPercent = 4.5,
) {
  const safeGrossReturn = toNumber(grossReturn);
  const safeStake = toNumber(stake);
  const commission = Math.max(0, toNumber(commissionPercent)) / 100;

  const profit = Math.max(0, safeGrossReturn - safeStake);
  const netProfit = profit * (1 - commission);

  return Number((safeStake + netProfit).toFixed(2));
}

export function calculateExchangeBackReturn(
  stake: number,
  odds: number,
  commissionPercent = 4.5,
) {
  const safeStake = toNumber(stake);
  const safeOdds = toNumber(odds);

  if (safeStake <= 0 || safeOdds <= 1) {
    return {
      grossReturn: 0,
      netReturn: 0,
      netProfit: 0,
    };
  }

  const grossReturn = safeStake * safeOdds;
  const netReturn = applyExchangeCommissionToReturn(grossReturn, safeStake, commissionPercent);

  return {
    grossReturn: Number(grossReturn.toFixed(2)),
    netReturn: Number(netReturn.toFixed(2)),
    netProfit: Number((netReturn - safeStake).toFixed(2)),
  };
}

/**
 * Para exchange LAY:
 * - stake = quanto você ganha se a lay vencer
 * - responsabilidade = stake * (odd - 1)
 * - comissão cai sobre o lucro da lay
 */
export function calculateExchangeLayResult(
  stake: number,
  odds: number,
  commissionPercent = 4.5,
) {
  const safeStake = toNumber(stake);
  const safeOdds = toNumber(odds);
  const liability = calculateLayLiability(safeStake, safeOdds);
  const commission = Math.max(0, toNumber(commissionPercent)) / 100;

  const grossProfitIfGreen = safeStake;
  const netProfitIfGreen = grossProfitIfGreen * (1 - commission);
  const netReturnIfGreen = liability + netProfitIfGreen;

  return {
    liability: Number(liability.toFixed(2)),
    grossProfitIfGreen: Number(grossProfitIfGreen.toFixed(2)),
    netProfitIfGreen: Number(netProfitIfGreen.toFixed(2)),
    netReturnIfGreen: Number(netReturnIfGreen.toFixed(2)),
    netProfitIfRed: Number((-liability).toFixed(2)),
  };
}

export function getBetExposure(params: {
  stake: number;
  odds: number;
  operationType?: string | null;
  isExchange?: boolean;
  exchangeSide?: string | null;
  liability?: number | null;
}) {
  const stake = toNumber(params.stake);
  const odds = toNumber(params.odds);
  const isExchange = Boolean(params.isExchange);
  const exchangeSide = normalizeExchangeSide(params.exchangeSide);
  const isFreebet = isFreebetExtraction(params.operationType);

  if (isFreebet) return 0;

  if (isExchange && exchangeSide === 'lay') {
    const informedLiability = toNumber(params.liability, Number.NaN);

    if (Number.isFinite(informedLiability) && informedLiability > 0) {
      return Number(informedLiability.toFixed(2));
    }

    return calculateLayLiability(stake, odds);
  }

  return Number(stake.toFixed(2));
}

function getCashoutExposure(params: {
  stake: number;
  odds: number;
  operationType?: string | null;
  isExchange?: boolean;
  exchangeSide?: string | null;
  liability?: number | null;
}) {
  const stake = toNumber(params.stake);
  const odds = toNumber(params.odds);
  const freebet = isFreebetExtraction(params.operationType);
  const isExchange = Boolean(params.isExchange);
  const exchangeSide = normalizeExchangeSide(params.exchangeSide);

  if (freebet) return 0;

  if (isExchange && exchangeSide === 'lay') {
    const informedLiability = toNumber(params.liability, Number.NaN);

    if (Number.isFinite(informedLiability) && informedLiability > 0) {
      return Number(informedLiability.toFixed(2));
    }

    return calculateLayLiability(stake, odds);
  }

  return Number(stake.toFixed(2));
}

export function calculateGrossReturn(params: {
  stake: number;
  odds: number;
  boostedPercentage?: number;
  isExchange?: boolean;
  exchangeSide?: string | null;
  exchangeCommission?: number;
  result: BetStatus;
  grossReturn?: number;
  cashoutAmount?: number | null;
}) {
  const stake = toNumber(params.stake);
  const odds = toNumber(params.odds);
  const boostedPercentage = toNumber(params.boostedPercentage);
  const boostedOdds = getBoostedOdds(odds, boostedPercentage);
  const isExchange = Boolean(params.isExchange);
  const exchangeSide = normalizeExchangeSide(params.exchangeSide);
  const exchangeCommission = toNumber(params.exchangeCommission, 4.5);

  if (isExchange && exchangeSide === 'lay') {
    const lay = calculateExchangeLayResult(stake, odds, exchangeCommission);

    switch (params.result) {
      case 'green':
        return Number(lay.netReturnIfGreen.toFixed(2));

      case 'cashout':
        return Number(toNumber(params.cashoutAmount, params.grossReturn).toFixed(2));

      case 'cancelled':
        return Number(lay.liability.toFixed(2));

      case 'red':
      case 'pending':
      default:
        return 0;
    }
  }

  switch (params.result) {
    case 'green': {
      const gross = stake * boostedOdds;

      return isExchange
        ? applyExchangeCommissionToReturn(gross, stake, exchangeCommission)
        : Number(gross.toFixed(2));
    }

    case 'cashout':
      return Number(toNumber(params.cashoutAmount, params.grossReturn).toFixed(2));

    case 'cancelled':
      return Number(stake.toFixed(2));

    case 'red':
    case 'pending':
    default:
      return 0;
  }
}

export function calculateNetProfit(params: {
  stake: number;
  odds: number;
  boostedPercentage?: number;
  isExchange?: boolean;
  exchangeSide?: string | null;
  exchangeCommission?: number;
  result: BetStatus;
  operationType?: string | null;
  grossReturn?: number;
  cashoutAmount?: number | null;
  liability?: number | null;
}) {
  const stake = toNumber(params.stake);
  const odds = toNumber(params.odds);
  const commission = toNumber(params.exchangeCommission, 4.5);
  const boostedOdds = getBoostedOdds(
    toNumber(params.odds),
    toNumber(params.boostedPercentage),
  );
  const freebet = isFreebetExtraction(params.operationType);
  const isExchange = Boolean(params.isExchange);
  const exchangeSide = normalizeExchangeSide(params.exchangeSide);

  if (isExchange && exchangeSide === 'lay') {
    const lay = calculateExchangeLayResult(stake, odds, commission);

    switch (params.result) {
      case 'green':
        return Number(lay.netProfitIfGreen.toFixed(2));

      case 'cashout': {
        const cashoutAmount = toNumber(params.cashoutAmount, params.grossReturn);
        const realExposure = getCashoutExposure({
          stake,
          odds,
          operationType: params.operationType,
          isExchange,
          exchangeSide,
          liability: params.liability ?? lay.liability,
        });

        return Number((cashoutAmount - realExposure).toFixed(2));
      }

      case 'cancelled':
        return 0;

      case 'red':
        return freebet ? 0 : Number((-lay.liability).toFixed(2));

      case 'pending':
      default:
        return 0;
    }
  }

  switch (params.result) {
    case 'green': {
      const fullReturn = stake * boostedOdds;
      const adjustedReturn = isExchange
        ? applyExchangeCommissionToReturn(fullReturn, stake, commission)
        : fullReturn;

      return Number((adjustedReturn - stake).toFixed(2));
    }

    case 'cashout': {
      const cashoutAmount = toNumber(params.cashoutAmount, params.grossReturn);
      const realExposure = getCashoutExposure({
        stake,
        odds,
        operationType: params.operationType,
        isExchange,
        exchangeSide,
        liability: params.liability,
      });

      return Number((cashoutAmount - realExposure).toFixed(2));
    }

    case 'cancelled':
      return 0;

    case 'red':
      return freebet ? 0 : Number((-stake).toFixed(2));

    case 'pending':
    default:
      return 0;
  }
}

/**
 * =========================
 * HEDGE / BOLSA
 * =========================
 */

export function calculateLayStakeFromBackHedge(params: {
  backStake: number;
  backOdds: number;
  layOdds: number;
  exchangeCommission?: number;
}) {
  const backStake = toNumber(params.backStake);
  const backOdds = toNumber(params.backOdds);
  const layOdds = toNumber(params.layOdds);
  const commission = Math.max(0, toNumber(params.exchangeCommission, 4.5)) / 100;

  if (backStake <= 0 || backOdds <= 1 || layOdds <= 1) {
    return {
      layStake: 0,
      liability: 0,
    };
  }

  const layStake = (backStake * backOdds) / (layOdds - commission);
  const liability = calculateLayLiability(layStake, layOdds);

  return {
    layStake: Number(layStake.toFixed(2)),
    liability: Number(liability.toFixed(2)),
  };
}

export function calculateLayStakeFromTargetReturn(params: {
  targetReturn: number;
  layOdds: number;
  exchangeCommission?: number;
}) {
  const targetReturn = toNumber(params.targetReturn);
  const layOdds = toNumber(params.layOdds);
  const commission = Math.max(0, toNumber(params.exchangeCommission, 4.5)) / 100;

  if (targetReturn <= 0 || layOdds <= 1) {
    return {
      layStake: 0,
      liability: 0,
    };
  }

  const denominator = (layOdds - 1) + (1 - commission);

  if (denominator <= 0) {
    return {
      layStake: 0,
      liability: 0,
    };
  }

  const layStake = targetReturn / denominator;
  const liability = calculateLayLiability(layStake, layOdds);

  return {
    layStake: Number(layStake.toFixed(2)),
    liability: Number(liability.toFixed(2)),
  };
}

/**
 * =========================
 * ARBITRAGEM
 * =========================
 */

export type ArbitrageLegInput = {
  odds: number;
  boostedPercentage?: number;
  isExchange?: boolean;
  exchangeSide?: string | null;
  exchangeCommission?: number;
};

export type ArbitrageLegResult = {
  odds: number;
  boostedPercentage: number;
  effectiveOdds: number;
  exposure: number;
  stake: number;
  liability: number;
  grossReturn: number;
  netReturn: number;
  netProfit: number;
  isExchange: boolean;
  exchangeSide: ExchangeSide;
  exchangeCommission: number;
};

export type ArbitrageCalculationResult = {
  isArbitrage: boolean;
  inverseSum: number;
  marginPercent: number;
  totalStake: number;
  targetReturn: number;
  profitValue: number;
  profitPercent: number;
  legs: ArbitrageLegResult[];
};

export function getArbitrageEffectiveOdds(leg: ArbitrageLegInput) {
  const rawOdds = toNumber(leg.odds);
  const boostedPercentage = toNumber(leg.boostedPercentage, 0);
  const isExchange = Boolean(leg.isExchange);
  const exchangeCommission = Math.max(0, toNumber(leg.exchangeCommission, 4.5)) / 100;
  const exchangeSide = normalizeExchangeSide(leg.exchangeSide);

  if (rawOdds <= 1) return 0;

  if (!isExchange) {
    return Number(getBoostedOdds(rawOdds, boostedPercentage).toFixed(4));
  }

  if (exchangeSide === 'lay') {
    const effectiveOdds = 1 + (1 - exchangeCommission) / (rawOdds - 1);
    return Number(effectiveOdds.toFixed(4));
  }

  const boostedOdds = getBoostedOdds(rawOdds, boostedPercentage);
  const effectiveOdds = 1 + (boostedOdds - 1) * (1 - exchangeCommission);

  return Number(effectiveOdds.toFixed(4));
}

export function calculateArbitrageFromTotalStake(
  totalStake: number,
  inputLegs: ArbitrageLegInput[],
): ArbitrageCalculationResult {
  const safeTotalStake = toNumber(totalStake);

  const normalizedLegs = inputLegs.map((leg) => {
    const odds = toNumber(leg.odds);
    const boostedPercentage = toNumber(leg.boostedPercentage, 0);
    const isExchange = Boolean(leg.isExchange);
    const exchangeCommission = toNumber(leg.exchangeCommission, 4.5);
    const exchangeSide = normalizeExchangeSide(leg.exchangeSide);
    const effectiveOdds = getArbitrageEffectiveOdds({
      odds,
      boostedPercentage,
      isExchange,
      exchangeSide,
      exchangeCommission,
    });

    return {
      odds,
      boostedPercentage,
      isExchange,
      exchangeSide,
      exchangeCommission,
      effectiveOdds,
    };
  });

  const inverseSum = normalizedLegs.reduce((sum, leg) => {
    if (leg.effectiveOdds <= 1) return sum + 999999;
    return sum + 1 / leg.effectiveOdds;
  }, 0);

  if (!normalizedLegs.length || safeTotalStake <= 0 || inverseSum >= 1) {
    return {
      isArbitrage: false,
      inverseSum: Number(inverseSum.toFixed(6)),
      marginPercent: Number(((1 - inverseSum) * 100).toFixed(2)),
      totalStake: Number(safeTotalStake.toFixed(2)),
      targetReturn: 0,
      profitValue: 0,
      profitPercent: 0,
      legs: normalizedLegs.map((leg) => ({
        odds: leg.odds,
        boostedPercentage: leg.boostedPercentage,
        effectiveOdds: leg.effectiveOdds,
        exposure: 0,
        stake: 0,
        liability: 0,
        grossReturn: 0,
        netReturn: 0,
        netProfit: 0,
        isExchange: leg.isExchange,
        exchangeSide: leg.exchangeSide,
        exchangeCommission: leg.exchangeCommission,
      })),
    };
  }

  const targetReturn = safeTotalStake / inverseSum;

  const legs = normalizedLegs.map((leg) => {
    const exposure = Number((targetReturn / leg.effectiveOdds).toFixed(2));

    if (leg.isExchange && leg.exchangeSide === 'lay') {
      const liability = exposure;
      const stake = leg.odds > 1 ? Number((liability / (leg.odds - 1)).toFixed(2)) : 0;

      const lay = calculateExchangeLayResult(stake, leg.odds, leg.exchangeCommission);
      const netReturn = lay.netReturnIfGreen;
      const netProfit = Number((netReturn - safeTotalStake).toFixed(2));

      return {
        odds: leg.odds,
        boostedPercentage: leg.boostedPercentage,
        effectiveOdds: leg.effectiveOdds,
        exposure: liability,
        stake,
        liability,
        grossReturn: netReturn,
        netReturn,
        netProfit,
        isExchange: true,
        exchangeSide: 'lay' as const,
        exchangeCommission: leg.exchangeCommission,
      };
    }

    const stake = exposure;
    const liability = 0;

    const netReturn =
      leg.isExchange && leg.exchangeSide === 'back'
        ? calculateExchangeBackReturn(stake, leg.odds, leg.exchangeCommission).netReturn
        : Number((stake * getBoostedOdds(leg.odds, leg.boostedPercentage)).toFixed(2));

    const netProfit = Number((netReturn - safeTotalStake).toFixed(2));

    return {
      odds: leg.odds,
      boostedPercentage: leg.boostedPercentage,
      effectiveOdds: leg.effectiveOdds,
      exposure,
      stake,
      liability,
      grossReturn: netReturn,
      netReturn,
      netProfit,
      isExchange: leg.isExchange,
      exchangeSide: leg.exchangeSide,
      exchangeCommission: leg.exchangeCommission,
    };
  });

  const usedStake = legs.reduce((sum, leg) => sum + leg.exposure, 0);
  const realTargetReturn = legs.length > 0 ? Math.min(...legs.map((leg) => leg.netReturn)) : 0;

  const profitValue = Number((realTargetReturn - usedStake).toFixed(2));
  const profitPercent =
    usedStake > 0 ? Number(((profitValue / usedStake) * 100).toFixed(2)) : 0;

  return {
    isArbitrage: true,
    inverseSum: Number(inverseSum.toFixed(6)),
    marginPercent: Number(((1 - inverseSum) * 100).toFixed(2)),
    totalStake: Number(usedStake.toFixed(2)),
    targetReturn: Number(realTargetReturn.toFixed(2)),
    profitValue,
    profitPercent,
    legs,
  };
}

export function calculateArbitrageFromTargetReturn(
  targetReturn: number,
  inputLegs: ArbitrageLegInput[],
): ArbitrageCalculationResult {
  const safeTargetReturn = toNumber(targetReturn);

  const legs: ArbitrageLegResult[] = inputLegs.map((leg) => {
    const odds = toNumber(leg.odds);
    const boostedPercentage = toNumber(leg.boostedPercentage, 0);
    const isExchange = Boolean(leg.isExchange);
    const exchangeCommission = toNumber(leg.exchangeCommission, 4.5);
    const exchangeSide = normalizeExchangeSide(leg.exchangeSide);
    const effectiveOdds = getArbitrageEffectiveOdds({
      odds,
      boostedPercentage,
      isExchange,
      exchangeSide,
      exchangeCommission,
    });

    const exposure =
      effectiveOdds > 1 ? Number((safeTargetReturn / effectiveOdds).toFixed(2)) : 0;

    if (isExchange && exchangeSide === 'lay') {
      const liability = exposure;
      const stake = odds > 1 ? Number((liability / (odds - 1)).toFixed(2)) : 0;
      const lay = calculateExchangeLayResult(stake, odds, exchangeCommission);
      const netReturn = lay.netReturnIfGreen;

      return {
        odds,
        boostedPercentage,
        effectiveOdds,
        exposure: liability,
        stake,
        liability,
        grossReturn: netReturn,
        netReturn,
        netProfit: Number((netReturn - safeTargetReturn).toFixed(2)),
        isExchange,
        exchangeSide,
        exchangeCommission,
      };
    }

    const stake = exposure;
    const liability = 0;
    const netReturn =
      isExchange && exchangeSide === 'back'
        ? calculateExchangeBackReturn(stake, odds, exchangeCommission).netReturn
        : Number((stake * getBoostedOdds(odds, boostedPercentage)).toFixed(2));

    return {
      odds,
      boostedPercentage,
      effectiveOdds,
      exposure,
      stake,
      liability,
      grossReturn: netReturn,
      netReturn,
      netProfit: Number((netReturn - safeTargetReturn).toFixed(2)),
      isExchange,
      exchangeSide,
      exchangeCommission,
    };
  });

  const totalStake = legs.reduce((sum, leg) => sum + leg.exposure, 0);
  const inverseSum = legs.reduce((sum, leg) => {
    if (leg.effectiveOdds <= 1) return sum + 999999;
    return sum + 1 / leg.effectiveOdds;
  }, 0);

  const profitValue = Number((safeTargetReturn - totalStake).toFixed(2));
  const profitPercent =
    totalStake > 0 ? Number(((profitValue / totalStake) * 100).toFixed(2)) : 0;

  return {
    isArbitrage: inverseSum < 1,
    inverseSum: Number(inverseSum.toFixed(6)),
    marginPercent: Number(((1 - inverseSum) * 100).toFixed(2)),
    totalStake: Number(totalStake.toFixed(2)),
    targetReturn: Number(safeTargetReturn.toFixed(2)),
    profitValue,
    profitPercent,
    legs,
  };
}

export function enrichBet<T extends BetLike>(
  bet: T,
): T & {
  operation_type: string;
  stake: number;
  odds: number;
  boosted_percentage: number;
  boosted_odds: number;
  exchange_commission: number;
  exchange_side: ExchangeSide;
  cashout_amount: number | null;
  gross_return: number;
  net_profit: number;
  exposure: number;
  liability: number;
} {
  const stake = toNumber(bet.stake);
  const odds = toNumber(bet.odds);
  const boostedPercentage = toNumber(bet.boosted_percentage);
  const boostedOdds = getBoostedOdds(odds, boostedPercentage);
  const result = (bet.result || 'pending') as BetStatus;
  const operationType = bet.operation_type || 'simple_bet';
  const exchangeCommission = toNumber(bet.exchange_commission, 4.5);
  const exchangeSide = normalizeExchangeSide(
    bet.exchange_side ?? bet.bet_side ?? bet.side ?? 'back',
  );

  const storedLiability = toNumber(bet.liability, Number.NaN);

  const liability =
    Boolean(bet.is_exchange) && exchangeSide === 'lay'
      ? Number.isFinite(storedLiability) && storedLiability > 0
        ? Number(storedLiability.toFixed(2))
        : calculateLayLiability(stake, odds)
      : 0;

  const cashoutAmount = toNumber(bet.cashout_amount ?? bet.cashout_value, Number.NaN);

  const normalizedCashoutAmount = Number.isFinite(cashoutAmount)
    ? Number(cashoutAmount.toFixed(2))
    : null;

  const grossReturn = calculateGrossReturn({
    stake,
    odds,
    boostedPercentage,
    isExchange: Boolean(bet.is_exchange),
    exchangeSide,
    exchangeCommission,
    result,
    grossReturn: toNumber(bet.gross_return, 0),
    cashoutAmount: normalizedCashoutAmount,
  });

  const netProfit = calculateNetProfit({
    stake,
    odds,
    boostedPercentage,
    isExchange: Boolean(bet.is_exchange),
    exchangeSide,
    exchangeCommission,
    result,
    operationType,
    grossReturn,
    cashoutAmount: normalizedCashoutAmount,
    liability,
  });

  const exposure = getBetExposure({
    stake,
    odds,
    operationType,
    isExchange: Boolean(bet.is_exchange),
    exchangeSide,
    liability,
  });

  return {
    ...bet,
    operation_type: operationType,
    stake,
    odds,
    boosted_percentage: boostedPercentage,
    boosted_odds: boostedOdds,
    exchange_commission: exchangeCommission,
    exchange_side: exchangeSide,
    cashout_amount: normalizedCashoutAmount,
    gross_return: grossReturn,
    net_profit: netProfit,
    exposure: Number(exposure.toFixed(2)),
    liability,
  };
}