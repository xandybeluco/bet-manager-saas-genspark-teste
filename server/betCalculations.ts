/**
 * Funções de cálculo para apostas com lógica avançada
 */

export interface BetInput {
  odds: number;
  stake: number;
  betType: "back" | "lay";
  isExchangeBet: boolean;
  exchangeCommission: number;
  isFreebet: boolean;
  boostType: "none" | "25" | "30" | "50";
}

export interface BetCalculation {
  finalOdds: number;
  liability: number;
  potentialProfit: number;
  potentialReturn: number;
}

/**
 * Calcula as odds finais com boost aplicado
 */
export function calculateFinalOdds(odds: number, boostType: "none" | "25" | "30" | "50"): number {
  const boostPercentages: Record<string, number> = {
    none: 0,
    "25": 0.25,
    "30": 0.30,
    "50": 0.50,
  };

  const boost = boostPercentages[boostType] || 0;
  return odds * (1 + boost);
}

/**
 * Calcula a liability para apostas Lay
 */
export function calculateLiability(odds: number, stake: number): number {
  return (odds - 1) * stake;
}

/**
 * Calcula o lucro potencial de uma aposta
 * Comissão de exchange só é aplicada quando a aposta ganha
 */
export function calculatePotentialProfit(
  odds: number,
  stake: number,
  betType: "back" | "lay",
  isExchangeBet: boolean,
  exchangeCommission: number,
  isFreebet: boolean
): number {
  let profit = 0;

  if (betType === "back") {
    // Back bet: lucro = (odds - 1) * stake
    profit = (odds - 1) * stake;
  } else {
    // Lay bet: lucro = stake (quando ganha)
    profit = stake;
  }

  // Comissão de exchange só é aplicada quando a aposta ganha
  if (isExchangeBet && profit > 0) {
    profit = profit * (1 - exchangeCommission / 100);
  }

  // Freebet: não subtrai o stake do saldo
  // O lucro é apenas (odds - 1) * stake
  if (isFreebet && betType === "back") {
    profit = (odds - 1) * stake;
  }

  return profit;
}

/**
 * Calcula o retorno potencial de uma aposta
 */
export function calculatePotentialReturn(
  odds: number,
  stake: number,
  betType: "back" | "lay",
  isExchangeBet: boolean,
  exchangeCommission: number,
  isFreebet: boolean
): number {
  if (betType === "lay") {
    return 0; // Lay bets não têm retorno, apenas liability
  }

  let returnValue = odds * stake;

  if (isExchangeBet && returnValue > 0) {
    returnValue = returnValue * (1 - exchangeCommission / 100);
  }

  return returnValue;
}

/**
 * Calcula todos os valores de uma aposta
 */
export function calculateBet(input: BetInput): BetCalculation {
  const finalOdds = calculateFinalOdds(input.odds, input.boostType);
  const liability = input.betType === "lay" ? calculateLiability(finalOdds, input.stake) : 0;
  const potentialProfit = calculatePotentialProfit(
    finalOdds,
    input.stake,
    input.betType,
    input.isExchangeBet,
    input.exchangeCommission,
    input.isFreebet
  );
  const potentialReturn = calculatePotentialReturn(
    finalOdds,
    input.stake,
    input.betType,
    input.isExchangeBet,
    input.exchangeCommission,
    input.isFreebet
  );

  return {
    finalOdds,
    liability,
    potentialProfit,
    potentialReturn,
  };
}

/**
 * Calcula o impacto de uma aposta no saldo da casa de apostas
 */
export function calculateBalanceImpact(
  currentBalance: number,
  bet: BetInput,
  result: "pending" | "green" | "red"
): number {
  const calculation = calculateBet(bet);
  let newBalance = currentBalance;

  if (result === "pending") {
    // Quando a aposta é colocada
    if (bet.isFreebet) {
      // Freebet não subtrai do saldo
      return newBalance;
    }

    if (bet.betType === "lay" && bet.isExchangeBet) {
      // Lay exchange: subtrai a liability
      newBalance -= calculation.liability;
    } else if (bet.betType === "back") {
      // Back bet: subtrai o stake
      newBalance -= bet.stake;
    }
  } else if (result === "green") {
    // Quando a aposta ganha
    if (bet.isFreebet) {
      // Freebet: adiciona apenas o lucro
      newBalance += calculation.potentialProfit;
    } else if (bet.betType === "lay" && bet.isExchangeBet) {
      // Lay exchange: adiciona o stake (menos comissão)
      newBalance += bet.stake * (1 - bet.exchangeCommission / 100);
    } else if (bet.betType === "back") {
      // Back bet: adiciona o retorno
      newBalance += calculation.potentialReturn;
    }
  } else if (result === "red") {
    // Quando a aposta perde
    if (bet.isFreebet) {
      // Freebet: nenhuma mudança
      return newBalance;
    }

    if (bet.betType === "lay" && bet.isExchangeBet) {
      // Lay exchange: subtrai a liability (já foi subtraída quando colocada)
      // Nenhuma ação adicional
    } else if (bet.betType === "back") {
      // Back bet: o stake já foi subtraído
      // Nenhuma ação adicional
    }
  }

  return newBalance;
}

/**
 * Calcula o lucro total de uma operação com múltiplas apostas
 */
export function calculateOperationProfit(bets: BetInput[], results: ("green" | "red")[]): number {
  let totalProfit = 0;

  bets.forEach((bet, index) => {
    const calculation = calculateBet(bet);
    const result = results[index];

    if (result === "green") {
      totalProfit += calculation.potentialProfit;
    } else if (result === "red") {
      if (!bet.isFreebet) {
        totalProfit -= bet.stake;
      }
    }
  });

  return totalProfit;
}

/**
 * Calcula o ROI de uma operação
 */
export function calculateROI(totalProfit: number, totalStake: number): number {
  if (totalStake === 0) return 0;
  return (totalProfit / totalStake) * 100;
}

/**
 * Valida uma operação de FreeBet Extraction
 * Deve ter exatamente 2 apostas: 1 normal e 1 exchange
 */
export function validateFreebetExtraction(bets: BetInput[]): boolean {
  if (bets.length !== 2) return false;

  const normalBet = bets.find((b) => !b.isExchangeBet);
  const exchangeBet = bets.find((b) => b.isExchangeBet);

  return !!normalBet && !!exchangeBet;
}

/**
 * Calcula o lucro garantido de uma operação de FreeBet Extraction
 */
export function calculateFreebetExtractionProfit(bets: BetInput[]): number {
  if (!validateFreebetExtraction(bets)) return 0;

  const normalBet = bets.find((b) => !b.isExchangeBet)!;
  const exchangeBet = bets.find((b) => b.isExchangeBet)!;

  const normalCalc = calculateBet(normalBet);
  const exchangeCalc = calculateBet(exchangeBet);

  // Lucro garantido é o menor entre os dois lucros
  return Math.min(normalCalc.potentialProfit, exchangeCalc.potentialProfit);
}
