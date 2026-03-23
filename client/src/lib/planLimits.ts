import type { CurrentUserPlan } from '@/hooks/useCurrentUserPlan';

type LimitCheckResult = {
  allowed: boolean;
  reason?: string;
};

function hasReachedLimit(limit: number | null | undefined, currentCount: number) {
  if (limit == null) return false;
  return currentCount >= limit;
}

export function canCreateOperation(
  plan: CurrentUserPlan | null | undefined,
  currentCount: number,
): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (hasReachedLimit(plan.max_operations_per_month, currentCount)) {
    return {
      allowed: false,
      reason: `Você atingiu o limite de ${plan.max_operations_per_month} operações no seu plano.`,
    };
  }

  return { allowed: true };
}

export function canCreateBet(
  plan: CurrentUserPlan | null | undefined,
  currentCount: number,
): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (hasReachedLimit(plan.max_bets_per_month, currentCount)) {
    return {
      allowed: false,
      reason: `Você atingiu o limite de ${plan.max_bets_per_month} apostas no seu plano.`,
    };
  }

  return { allowed: true };
}

export function canCreateBookmaker(
  plan: CurrentUserPlan | null | undefined,
  currentCount: number,
): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (hasReachedLimit(plan.max_bookmakers, currentCount)) {
    return {
      allowed: false,
      reason: `Você atingiu o limite de ${plan.max_bookmakers} casas no seu plano.`,
    };
  }

  return { allowed: true };
}

export function canCreateBookmakerAccount(
  plan: CurrentUserPlan | null | undefined,
  currentCount: number,
): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (hasReachedLimit(plan.max_bookmaker_accounts, currentCount)) {
    return {
      allowed: false,
      reason: `Você atingiu o limite de ${plan.max_bookmaker_accounts} contas no seu plano.`,
    };
  }

  return { allowed: true };
}

export function canUseReports(plan: CurrentUserPlan | null | undefined): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (!plan.reports_enabled) {
    return {
      allowed: false,
      reason: 'Seu plano não inclui relatórios.',
    };
  }

  return { allowed: true };
}

export function canUseAdvancedReports(
  plan: CurrentUserPlan | null | undefined,
): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (!plan.advanced_reports_enabled) {
    return {
      allowed: false,
      reason: 'Seu plano não inclui relatórios avançados.',
    };
  }

  return { allowed: true };
}

export function canExport(plan: CurrentUserPlan | null | undefined): LimitCheckResult {
  if (!plan) {
    return {
      allowed: false,
      reason: 'Plano não carregado.',
    };
  }

  if (!plan.export_enabled) {
    return {
      allowed: false,
      reason: 'Seu plano não inclui exportação.',
    };
  }

  return { allowed: true };
}