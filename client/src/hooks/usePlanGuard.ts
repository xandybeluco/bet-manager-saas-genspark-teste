import { useMemo } from 'react';
import { usePlan, type PlanAccess } from '@/hooks/usePlan';
import { useCurrentUserPlan } from '@/hooks/useCurrentUserPlan';

export type PlanTone = 'success' | 'warning' | 'danger';

export type OperationPreset =
  | 'simple_bet'
  | 'double_attempt'
  | 'odds_boost'
  | 'freebet_extraction'
  | 'arbitrage';

export type GuardedFeature =
  | 'multiLaunch'
  | 'reports'
  | 'advancedTutorial'
  | 'oddsBoost'
  | 'freebet'
  | 'multiLegOperation';

export type PermissionResult = {
  enabled: boolean;
  badge?: string;
  reason?: string;
};

type UsePlanGuardArgs = {
  operationBetCount?: number;
  isEditMode?: boolean;
  bookmakerCount?: number;
  bookmakerAccountCount?: number;
};

function isFiniteLimit(value: number | null | undefined) {
  return value !== null && value !== undefined && Number.isFinite(value);
}

function readNullableNumber(value: unknown, fallback: number | null = null) {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function mergePlanAccess(
  basePlan: PlanAccess,
  currentUserPlan: ReturnType<typeof useCurrentUserPlan>['data'],
): PlanAccess {
  if (!currentUserPlan) {
    return basePlan;
  }

  const backendPlanCode = currentUserPlan.plan_code === 'pro' ? 'pro' : 'free';
  const isPro = backendPlanCode === 'pro';

  const maxOperations = readNullableNumber(
    currentUserPlan.max_operations_per_month,
    basePlan.limits.maxOperations,
  );

  const maxBetsPerMonth = readNullableNumber(
    currentUserPlan.max_bets_per_month,
    basePlan.limits.maxBetsPerMonth,
  );

  const maxBetsPerOperation = readNullableNumber(
    currentUserPlan.max_bets_per_operation,
    basePlan.limits.maxBetsPerOperation,
  );

  const maxBookmakers = readNullableNumber(
    currentUserPlan.max_bookmakers,
    basePlan.limits.maxBookmakers,
  );

  const maxBookmakerAccounts = readNullableNumber(
    currentUserPlan.max_bookmaker_accounts,
    basePlan.limits.maxBookmakerAccounts,
  );

  const operationsRemaining =
    maxOperations === null ? null : Math.max(maxOperations - basePlan.usage.operationsUsed, 0);

  const betsRemainingThisMonth =
    maxBetsPerMonth === null ? null : Math.max(maxBetsPerMonth - basePlan.usage.betsUsed, 0);

  const bookmakersRemaining =
    maxBookmakers === null ? null : Math.max(maxBookmakers - basePlan.usage.bookmakersUsed, 0);

  const bookmakerAccountsRemaining =
    maxBookmakerAccounts === null
      ? null
      : Math.max(maxBookmakerAccounts - basePlan.usage.bookmakerAccountsUsed, 0);

  return {
    ...basePlan,
    plan: backendPlanCode,
    isPro,
    limits: {
      maxOperations,
      maxBetsPerMonth,
      maxBetsPerOperation,
      maxBookmakers,
      maxBookmakerAccounts,
    },
    usage: {
      ...basePlan.usage,
      operationsRemaining,
      betsRemainingThisMonth,
      bookmakersRemaining,
      bookmakerAccountsRemaining,
    },
    features: {
      multiLaunch:
        typeof currentUserPlan.multi_launch === 'boolean'
          ? currentUserPlan.multi_launch
          : isPro || basePlan.features.multiLaunch,
      reports:
        typeof currentUserPlan.reports_enabled === 'boolean'
          ? currentUserPlan.reports_enabled
          : isPro || basePlan.features.reports,
      advancedTutorial:
        typeof currentUserPlan.advanced_reports_enabled === 'boolean'
          ? currentUserPlan.advanced_reports_enabled
          : isPro || basePlan.features.advancedTutorial,
    },
  };
}

export function usePlanGuard(args: UsePlanGuardArgs = {}) {
  const {
    operationBetCount = 0,
    isEditMode = false,
    bookmakerCount = 0,
    bookmakerAccountCount = 0,
  } = args;

  const { plan } = usePlan();
  const { data: currentUserPlan } = useCurrentUserPlan();

  return useMemo(() => {
    const saas: PlanAccess = mergePlanAccess(plan, currentUserPlan);

    const hasOperationLimit = isFiniteLimit(saas.limits.maxOperations);
    const hasMonthlyBetLimit = isFiniteLimit(saas.limits.maxBetsPerMonth);
    const hasPerOperationBetLimit = isFiniteLimit(saas.limits.maxBetsPerOperation);
    const hasBookmakerLimit = isFiniteLimit(saas.limits.maxBookmakers);
    const hasBookmakerAccountLimit = isFiniteLimit(saas.limits.maxBookmakerAccounts);

    const canCreateOperation =
      isEditMode || saas.usage.operationsRemaining === null
        ? true
        : saas.usage.operationsRemaining > 0;

    const canCreateBetsThisMonth =
      isEditMode || saas.usage.betsRemainingThisMonth === null
        ? true
        : operationBetCount <= saas.usage.betsRemainingThisMonth;

    const canCreateBookmaker =
      saas.limits.maxBookmakers === null
        ? {
            allowed: true,
            reason: undefined,
          }
        : {
            allowed: bookmakerCount < saas.limits.maxBookmakers,
            reason:
              bookmakerCount >= saas.limits.maxBookmakers
                ? `Você atingiu o limite de ${saas.limits.maxBookmakers} casas do seu plano.`
                : undefined,
          };

    const canCreateBookmakerAccount =
      saas.limits.maxBookmakerAccounts === null
        ? {
            allowed: true,
            reason: undefined,
          }
        : {
            allowed: bookmakerAccountCount < saas.limits.maxBookmakerAccounts,
            reason:
              bookmakerAccountCount >= saas.limits.maxBookmakerAccounts
                ? `Você atingiu o limite de ${saas.limits.maxBookmakerAccounts} contas de casas do seu plano.`
                : undefined,
          };

    const isOverBetLimit = hasPerOperationBetLimit
      ? operationBetCount > (saas.limits.maxBetsPerOperation ?? 0)
      : false;

    const remainingBetSlots = hasPerOperationBetLimit
      ? Math.max((saas.limits.maxBetsPerOperation ?? 0) - operationBetCount, 0)
      : Number.POSITIVE_INFINITY;

    const remainingBookmakerSlots = hasBookmakerLimit
      ? Math.max((saas.limits.maxBookmakers ?? 0) - bookmakerCount, 0)
      : Number.POSITIVE_INFINITY;

    const remainingBookmakerAccountSlots = hasBookmakerAccountLimit
      ? Math.max((saas.limits.maxBookmakerAccounts ?? 0) - bookmakerAccountCount, 0)
      : Number.POSITIVE_INFINITY;

    const canUseMultiLaunch = saas.features.multiLaunch;
    const canUseMultiLegOperation = hasPerOperationBetLimit
      ? (saas.limits.maxBetsPerOperation ?? 0) > 1
      : true;

    const canUseOddsBoost = saas.isPro;
    const canUseFreebet = saas.isPro;

    const isNearBetLimit = hasPerOperationBetLimit
      ? operationBetCount > 0 &&
        operationBetCount >= Math.max((saas.limits.maxBetsPerOperation ?? 0) - 1, 1) &&
        !isOverBetLimit
      : false;

    const isNearMonthlyLimit =
      saas.usage.betsRemainingThisMonth !== null
        ? saas.usage.betsRemainingThisMonth > 0 && saas.usage.betsRemainingThisMonth <= 5
        : false;

    const isNearOperationLimit =
      saas.usage.operationsRemaining !== null
        ? saas.usage.operationsRemaining > 0 && saas.usage.operationsRemaining <= 3
        : false;

    let blockingReason: string | null = null;

    if (!canCreateOperation) {
      blockingReason = 'Você atingiu o limite de operações do seu plano.';
    } else if (!canCreateBetsThisMonth) {
      blockingReason = 'Você atingiu o limite mensal de apostas do seu plano.';
    } else if (isOverBetLimit) {
      blockingReason = `Esta operação ultrapassa o limite de ${saas.limits.maxBetsPerOperation} apostas por operação.`;
    }

    let upgradeMessage: string | null = null;

    if (!saas.isPro) {
      if (!canUseMultiLaunch) {
        upgradeMessage =
          'Faça upgrade para PRO para liberar Multi Launch, mais apostas por operação e limites maiores.';
      } else if (isNearBetLimit || isNearMonthlyLimit || isNearOperationLimit) {
        upgradeMessage =
          'Você está próximo do limite do plano atual. Faça upgrade para PRO para operar com mais folga.';
      } else {
        upgradeMessage =
          'Faça upgrade para PRO para liberar mais apostas por operação, Multi Launch e limites maiores.';
      }
    }

    const canSubmitOperation = canCreateOperation && canCreateBetsThisMonth && !isOverBetLimit;

    const submitBlockMessage = !canSubmitOperation
      ? blockingReason || upgradeMessage || 'Seu plano atual não permite salvar esta operação.'
      : null;

    const planStatusTone: PlanTone = !canCreateOperation
      ? 'danger'
      : !canCreateBetsThisMonth || isOverBetLimit
        ? 'warning'
        : isNearBetLimit || isNearMonthlyLimit || isNearOperationLimit
          ? 'warning'
          : 'success';

    const getBlockedMessage = (fallback?: string) =>
      fallback ||
      submitBlockMessage ||
      blockingReason ||
      upgradeMessage ||
      'Seu plano atual não permite esta ação.';

    const getFeaturePermission = (feature: GuardedFeature): PermissionResult => {
      switch (feature) {
        case 'multiLaunch':
          return canUseMultiLaunch
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Pro',
                reason: 'Multi Launch disponível apenas no plano Pro.',
              };

        case 'reports':
          return saas.features.reports
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Pro',
                reason: 'Relatórios disponíveis apenas no plano Pro.',
              };

        case 'advancedTutorial':
          return saas.features.advancedTutorial
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Pro',
                reason: 'Tutorial avançado disponível apenas no plano Pro.',
              };

        case 'oddsBoost':
          return canUseOddsBoost
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Pro',
                reason: 'Odd aumentada disponível apenas no plano Pro.',
              };

        case 'freebet':
          return canUseFreebet
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Pro',
                reason: 'Freebet disponível apenas no plano Pro.',
              };

        case 'multiLegOperation':
          return canUseMultiLegOperation
            ? { enabled: true }
            : {
                enabled: false,
                badge: 'Plano atual',
                reason: 'Seu plano atual não permite operações com múltiplas pontas.',
              };

        default:
          return { enabled: false, reason: 'Recurso indisponível.' };
      }
    };

    const getPresetPermission = (preset: OperationPreset): PermissionResult => {
      switch (preset) {
        case 'simple_bet':
          return { enabled: true };

        case 'arbitrage':
        case 'double_attempt':
          return getFeaturePermission('multiLegOperation');

        case 'odds_boost':
          return getFeaturePermission('oddsBoost');

        case 'freebet_extraction':
          return getFeaturePermission('freebet');

        default:
          return { enabled: false, reason: 'Preset indisponível.' };
      }
    };

    const canUsePreset = (preset: OperationPreset) => getPresetPermission(preset).enabled;
    const canUseBetType = (type: string) => getPresetPermission(type as OperationPreset).enabled;

    const canUseBoostValue = (boostValue: string | number) => {
      const numericBoost = Number(boostValue || 0);
      if (numericBoost <= 0) return true;
      return canUseOddsBoost;
    };

    return {
      saas,

      hasOperationLimit,
      hasMonthlyBetLimit,
      hasPerOperationBetLimit,
      hasBookmakerLimit,
      hasBookmakerAccountLimit,

      canCreateOperation,
      canCreateBetsThisMonth,
      canCreateBookmaker,
      canCreateBookmakerAccount,

      canUseMultiLaunch,
      canUseMultiLegOperation,
      canUseOddsBoost,
      canUseFreebet,

      isOverBetLimit,
      isNearBetLimit,
      isNearMonthlyLimit,
      isNearOperationLimit,

      remainingBetSlots,
      remainingBookmakerSlots,
      remainingBookmakerAccountSlots,

      blockingReason,
      upgradeMessage,
      canSubmitOperation,
      submitBlockMessage,
      planStatusTone,

      getBlockedMessage,
      getFeaturePermission,
      getPresetPermission,
      canUsePreset,
      canUseBetType,
      canUseBoostValue,
    };
  }, [plan, currentUserPlan, operationBetCount, isEditMode, bookmakerCount, bookmakerAccountCount]);
}