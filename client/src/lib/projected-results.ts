export type OutcomeKey = string;

export type EntrySide = 'back' | 'lay';

export type ProjectedEntry = {
  id: string;
  operation_id: string;
  bookmaker_id?: string | null;
  bookmaker_name?: string | null;

  outcome_key: OutcomeKey;
  side: EntrySide;
  stake: number;
  odds: number;
  commission_pct?: number | null;
  counts_as_exposure?: boolean;
  outcome_label?: string | null;
};

export type ProjectedScenario = {
  outcome_key: OutcomeKey;
  outcome_label: string;
  gross_return: number;
  net_result: number;
};

export type ProjectedOperationResult = {
  total_exposure: number;
  scenarios: ProjectedScenario[];
  min_net: number;
  max_net: number;
  min_roi_pct: number;
  max_roi_pct: number;
  guaranteed_profit: boolean;
};

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizePct(value?: number | null): number {
  const n = toNumber(value);
  return n > 0 ? n / 100 : 0;
}

function normalizeOutcomeKey(value: unknown): string {
  return String(value || '').trim();
}

function normalizeOutcomeLabel(value: unknown, fallback: string): string {
  const text = String(value || '').trim();
  return text || fallback;
}

/**
 * Quanto essa entrada realmente expõe de capital.
 * - back: stake
 * - lay: liability = stake * (odds - 1)
 * - freebet / extração sem caixa real: counts_as_exposure = false
 */
export function getEntryExposure(entry: ProjectedEntry): number {
  if (entry.counts_as_exposure === false) return 0;

  const stake = toNumber(entry.stake);
  const odds = toNumber(entry.odds);

  if (stake <= 0 || odds <= 0) return 0;

  if (entry.side === 'lay') {
    return Number((stake * Math.max(odds - 1, 0)).toFixed(2));
  }

  return Number(stake.toFixed(2));
}

/**
 * Retorno bruto que entra no cenário.
 *
 * BACK:
 * - se vence: stake * odds
 * - se perde: 0
 *
 * LAY:
 * - se o resultado apostado acontecer: perde a liability -> retorno 0
 * - se o resultado apostado NÃO acontecer:
 *   recebe de volta a liability reservada + lucro líquido da lay
 *
 * Comissão da exchange cai somente sobre o lucro da lay, nunca sobre a liability.
 */
export function getEntryGrossReturnForScenario(
  entry: ProjectedEntry,
  winningOutcome: OutcomeKey,
): number {
  const stake = toNumber(entry.stake);
  const odds = toNumber(entry.odds);
  const commission = normalizePct(entry.commission_pct);
  const entryOutcome = normalizeOutcomeKey(entry.outcome_key);
  const scenarioOutcome = normalizeOutcomeKey(winningOutcome);

  if (stake <= 0 || odds <= 0 || !entryOutcome || !scenarioOutcome) return 0;

  if (entry.side === 'back') {
    const wins = entryOutcome === scenarioOutcome;
    return wins ? Number((stake * odds).toFixed(2)) : 0;
  }

  const laidOutcomeHappened = entryOutcome === scenarioOutcome;
  const liability = stake * Math.max(odds - 1, 0);

  if (laidOutcomeHappened) {
    return 0;
  }

  const layNetProfit = stake * (1 - commission);
  return Number((liability + layNetProfit).toFixed(2));
}

export function calculateProjectedOperationResult(
  entries: ProjectedEntry[],
): ProjectedOperationResult {
  const validEntries = entries.filter((entry) => {
    const outcomeKey = normalizeOutcomeKey(entry.outcome_key);
    const stake = toNumber(entry.stake);
    const odds = toNumber(entry.odds);

    return Boolean(outcomeKey) && stake > 0 && odds > 0;
  });

  if (!validEntries.length) {
    return {
      total_exposure: 0,
      scenarios: [],
      min_net: 0,
      max_net: 0,
      min_roi_pct: 0,
      max_roi_pct: 0,
      guaranteed_profit: false,
    };
  }

  const uniqueOutcomes = Array.from(
    new Map(
      validEntries.map((entry) => {
        const outcomeKey = normalizeOutcomeKey(entry.outcome_key);
        return [
          outcomeKey,
          {
            outcome_key: outcomeKey,
            outcome_label: normalizeOutcomeLabel(entry.outcome_label, outcomeKey),
          },
        ];
      }),
    ).values(),
  );

  const totalExposure = Number(
    validEntries.reduce((sum, entry) => sum + getEntryExposure(entry), 0).toFixed(2),
  );

  const scenarios: ProjectedScenario[] = uniqueOutcomes.map((scenario) => {
    const grossReturn = Number(
      validEntries
        .reduce((sum, entry) => {
          return sum + getEntryGrossReturnForScenario(entry, scenario.outcome_key);
        }, 0)
        .toFixed(2),
    );

    const netResult = Number((grossReturn - totalExposure).toFixed(2));

    return {
      outcome_key: scenario.outcome_key,
      outcome_label: scenario.outcome_label,
      gross_return: grossReturn,
      net_result: netResult,
    };
  });

  const nets = scenarios.map((s) => s.net_result);
  const minNet = nets.length ? Math.min(...nets) : 0;
  const maxNet = nets.length ? Math.max(...nets) : 0;

  const minRoiPct =
    totalExposure > 0 ? Number(((minNet / totalExposure) * 100).toFixed(2)) : 0;
  const maxRoiPct =
    totalExposure > 0 ? Number(((maxNet / totalExposure) * 100).toFixed(2)) : 0;

  /**
   * Importante:
   * "green garantido" aqui significa:
   * - existem ao menos 2 cenários modelados
   * - todos os cenários modelados estão positivos
   *
   * Isso não afirma cobertura total do mercado real,
   * apenas do conjunto de outcomes representado na operação.
   */
  const guaranteedProfit = scenarios.length >= 2 && scenarios.every((s) => s.net_result > 0);

  return {
    total_exposure: totalExposure,
    scenarios,
    min_net: Number(minNet.toFixed(2)),
    max_net: Number(maxNet.toFixed(2)),
    min_roi_pct: minRoiPct,
    max_roi_pct: maxRoiPct,
    guaranteed_profit: guaranteedProfit,
  };
}

export function groupEntriesByOperation<T extends { operation_id: string }>(
  entries: T[],
): Record<string, T[]> {
  return entries.reduce<Record<string, T[]>>((acc, entry) => {
    if (!acc[entry.operation_id]) acc[entry.operation_id] = [];
    acc[entry.operation_id].push(entry);
    return acc;
  }, {});
}