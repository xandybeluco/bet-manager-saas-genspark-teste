import {
  calculateProjectedOperationResult,
  type ProjectedEntry,
  type ProjectedOperationResult,
} from './projected-results';

export type BetRecord = {
  id: string;
  operation_id: string;
  bookmaker_id?: string | null;
  bookmaker_name?: string | null;

  market?: string | null;
  selection?: string | null;

  bet_side?: string | null;
  exchange_side?: string | null;

  bet_type?: string | null;
  operation_type?: string | null;

  stake?: number | string | null;
  odds?: number | string | null;

  commission_pct?: number | string | null;
  exchange_commission?: number | string | null;

  boosted_percentage?: number | string | null;

  is_freebet?: boolean | null;
  is_freebet_extraction?: boolean | null;

  outcome_key?: string | null;
  outcome_label?: string | null;
};

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeSide(record: BetRecord): 'back' | 'lay' {
  const raw = String(record.bet_side || record.exchange_side || 'back').toLowerCase();

  if (raw.includes('lay') || raw.includes('contra') || raw === 'exchange_lay') {
    return 'lay';
  }

  return 'back';
}

function normalizeOutcomeKey(record: BetRecord): string {
  if (record.outcome_key && record.outcome_key.trim()) {
    return record.outcome_key.trim();
  }

  if (record.selection && record.selection.trim()) {
    return record.selection.trim().toLowerCase();
  }

  if (record.market && record.market.trim()) {
    return record.market.trim().toLowerCase();
  }

  return 'unknown';
}

function normalizeOutcomeLabel(record: BetRecord): string {
  return (
    record.outcome_label?.trim() ||
    record.selection?.trim() ||
    record.outcome_key?.trim() ||
    record.market?.trim() ||
    'Sem rótulo'
  );
}

function getRecordOdds(record: BetRecord): number {
  return toNumber(record.odds);
}

function getCommissionPct(record: BetRecord): number {
  const commissionPct = toNumber(record.commission_pct);
  if (commissionPct > 0) return commissionPct;

  const exchangeCommission = toNumber(record.exchange_commission);
  if (exchangeCommission > 0) return exchangeCommission;

  return 0;
}

function isFreebetStyleRecord(record: BetRecord): boolean {
  if (Boolean(record.is_freebet) || Boolean(record.is_freebet_extraction)) {
    return true;
  }

  const operationType = String(record.operation_type || '').toLowerCase();
  return operationType === 'freebet' || operationType === 'freebet_extraction';
}

export function mapBetRecordToProjectedEntry(record: BetRecord): ProjectedEntry {
  const isFreebetStyle = isFreebetStyleRecord(record);

  return {
    id: record.id,
    operation_id: record.operation_id,
    bookmaker_id: record.bookmaker_id,
    bookmaker_name: record.bookmaker_name,
    outcome_key: normalizeOutcomeKey(record),
    outcome_label: normalizeOutcomeLabel(record),
    side: normalizeSide(record),
    stake: toNumber(record.stake),
    odds: getRecordOdds(record),
    commission_pct: getCommissionPct(record),
    counts_as_exposure: !isFreebetStyle,
  };
}

export function calculateProjectedResultFromRecords(
  records: BetRecord[],
): ProjectedOperationResult {
  const entries = records.map(mapBetRecordToProjectedEntry);
  return calculateProjectedOperationResult(entries);
}