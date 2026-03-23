import { useMemo } from 'react';
import { useSettings, type SaasSettings } from '@/hooks/useBetData';
import { useCurrentUserPlan } from '@/hooks/useCurrentUserPlan';
import type { PlanCode } from '@/lib/types';

export type PlanLimits = {
  maxOperations: number | null;
  maxBetsPerMonth: number | null;
  maxBetsPerOperation: number | null;
  maxBookmakers: number | null;
  maxBookmakerAccounts: number | null;
};

export type PlanUsage = {
  operationsUsed: number;
  operationsRemaining: number | null;
  betsUsed: number;
  betsRemainingThisMonth: number | null;
  bookmakersUsed: number;
  bookmakersRemaining: number | null;
  bookmakerAccountsUsed: number;
  bookmakerAccountsRemaining: number | null;
};

export type PlanFeatures = {
  multiLaunch: boolean;
  reports: boolean;
  advancedTutorial: boolean;
};

export type PlanAccess = {
  plan: PlanCode;
  isPro: boolean;
  limits: PlanLimits;
  usage: PlanUsage;
  features: PlanFeatures;
  rawSettings: SaasSettings | null;
};

function toNullableNumber(value: unknown, fallback: number | null = null) {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function computeRemaining(used: number, limit: number | null, fallback: number | null = null) {
  if (limit === null) return null;
  if (!Number.isFinite(used)) return fallback;
  return Math.max(limit - used, 0);
}

function buildFallbackAccess(): PlanAccess {
  return {
    plan: 'free',
    isPro: false,
    limits: {
      maxOperations: 3,
      maxBetsPerMonth: 30,
      maxBetsPerOperation: 2,
      maxBookmakers: 3,
      maxBookmakerAccounts: 5,
    },
    usage: {
      operationsUsed: 0,
      operationsRemaining: 3,
      betsUsed: 0,
      betsRemainingThisMonth: 30,
      bookmakersUsed: 0,
      bookmakersRemaining: 3,
      bookmakerAccountsUsed: 0,
      bookmakerAccountsRemaining: 5,
    },
    features: {
      multiLaunch: false,
      reports: true,
      advancedTutorial: false,
    },
    rawSettings: null,
  };
}

function mapSettingsToPlanAccess(settings: SaasSettings | undefined): PlanAccess {
  const fallback = buildFallbackAccess();

  if (!settings) {
    return fallback;
  }

  const plan: PlanCode = settings.plan === 'pro' ? 'pro' : 'free';

  const limits: PlanLimits = {
    maxOperations: toNullableNumber(
      settings.limits?.max_operations,
      fallback.limits.maxOperations,
    ),
    maxBetsPerMonth: toNullableNumber(
      settings.limits?.max_bets_per_month,
      fallback.limits.maxBetsPerMonth,
    ),
    maxBetsPerOperation: toNullableNumber(
      settings.limits?.max_bets_per_operation,
      fallback.limits.maxBetsPerOperation,
    ),
    maxBookmakers: toNullableNumber(
      settings.limits?.max_bookmakers,
      fallback.limits.maxBookmakers,
    ),
    maxBookmakerAccounts: toNullableNumber(
      settings.limits?.max_bookmaker_accounts,
      fallback.limits.maxBookmakerAccounts,
    ),
  };

  const operationsUsed = toNumber(
    settings.usage?.operations_used,
    fallback.usage.operationsUsed,
  );

  const betsUsed = toNumber(settings.usage?.bets_used, fallback.usage.betsUsed);

  const bookmakersUsed = toNumber(
    (settings.usage as Record<string, unknown> | undefined)?.bookmakers_used,
    fallback.usage.bookmakersUsed,
  );

  const bookmakerAccountsUsed = toNumber(
    (settings.usage as Record<string, unknown> | undefined)?.bookmaker_accounts_used,
    fallback.usage.bookmakerAccountsUsed,
  );

  const operationsRemaining =
    toNullableNumber(
      settings.usage?.operations_remaining,
      computeRemaining(operationsUsed, limits.maxOperations, fallback.usage.operationsRemaining),
    ) ?? null;

  const betsRemainingThisMonth =
    toNullableNumber(
      settings.usage?.bets_remaining,
      computeRemaining(betsUsed, limits.maxBetsPerMonth, fallback.usage.betsRemainingThisMonth),
    ) ?? null;

  const bookmakersRemaining =
    toNullableNumber(
      (settings.usage as Record<string, unknown> | undefined)?.bookmakers_remaining,
      computeRemaining(bookmakersUsed, limits.maxBookmakers, fallback.usage.bookmakersRemaining),
    ) ?? null;

  const bookmakerAccountsRemaining =
    toNullableNumber(
      (settings.usage as Record<string, unknown> | undefined)?.bookmaker_accounts_remaining,
      computeRemaining(
        bookmakerAccountsUsed,
        limits.maxBookmakerAccounts,
        fallback.usage.bookmakerAccountsRemaining,
      ),
    ) ?? null;

  return {
    plan,
    isPro: plan === 'pro',
    limits,
    usage: {
      operationsUsed,
      operationsRemaining,
      betsUsed,
      betsRemainingThisMonth,
      bookmakersUsed,
      bookmakersRemaining,
      bookmakerAccountsUsed,
      bookmakerAccountsRemaining,
    },
    features: {
      multiLaunch: Boolean(
        (settings.features as Record<string, unknown> | undefined)?.multi_launch ??
          fallback.features.multiLaunch,
      ),
      reports: Boolean(
        (settings.features as Record<string, unknown> | undefined)?.reports_enabled ??
          fallback.features.reports,
      ),
      advancedTutorial: Boolean(
        (settings.features as Record<string, unknown> | undefined)?.advanced_reports_enabled ??
          fallback.features.advancedTutorial,
      ),
    },
    rawSettings: settings,
  };
}

export function usePlan() {
  const settingsQuery = useSettings();
  const currentPlanQuery = useCurrentUserPlan();
  const { data: settings, ...query } = settingsQuery;

  const plan = useMemo(() => {
    const fromSettings = mapSettingsToPlanAccess(settings);
    const currentPlan = currentPlanQuery.data;

    if (!currentPlan) {
      return fromSettings;
    }

    const normalizedPlan: PlanCode = currentPlan.plan_code === 'pro' ? 'pro' : 'free';

    return {
      ...fromSettings,
      plan: normalizedPlan,
      isPro: normalizedPlan === 'pro',
      limits: {
        maxOperations:
          currentPlan.max_operations_per_month ?? fromSettings.limits.maxOperations,
        maxBetsPerMonth:
          currentPlan.max_bets_per_month ?? fromSettings.limits.maxBetsPerMonth,
        maxBetsPerOperation:
          currentPlan.max_bets_per_operation ?? fromSettings.limits.maxBetsPerOperation,
        maxBookmakers: currentPlan.max_bookmakers ?? fromSettings.limits.maxBookmakers,
        maxBookmakerAccounts:
          currentPlan.max_bookmaker_accounts ?? fromSettings.limits.maxBookmakerAccounts,
      },
      features: {
        multiLaunch: Boolean(currentPlan.multi_launch ?? (normalizedPlan === 'pro')),
        reports: Boolean(currentPlan.reports_enabled),
        advancedTutorial: Boolean(currentPlan.advanced_reports_enabled),
      },
      rawSettings:
        settings && settings.plan !== normalizedPlan
          ? {
              ...settings,
              plan: normalizedPlan,
              plan_name: currentPlan.plan_name ?? settings.plan_name,
              subscription_status:
                currentPlan.subscription_status ?? settings.subscription_status,
              limits: {
                ...settings.limits,
                max_operations:
                  currentPlan.max_operations_per_month ?? settings.limits.max_operations,
                max_bets_per_month:
                  currentPlan.max_bets_per_month ?? settings.limits.max_bets_per_month,
                max_bets_per_operation:
                  currentPlan.max_bets_per_operation ?? settings.limits.max_bets_per_operation,
                max_bookmakers:
                  currentPlan.max_bookmakers ?? settings.limits.max_bookmakers,
                max_bookmaker_accounts:
                  currentPlan.max_bookmaker_accounts ?? settings.limits.max_bookmaker_accounts,
              },
              usage: settings.usage,
              features: {
                ...settings.features,
                reports_enabled: Boolean(currentPlan.reports_enabled),
                advanced_reports_enabled: Boolean(currentPlan.advanced_reports_enabled),
                export_enabled: Boolean(currentPlan.export_enabled),
                multi_launch: Boolean(currentPlan.multi_launch ?? (normalizedPlan === 'pro')),
              },
              raw_plan: settings.raw_plan,
            }
          : fromSettings.rawSettings,
    };
  }, [settings, currentPlanQuery.data]);

  return {
    ...query,
    isLoading: query.isLoading || currentPlanQuery.isLoading,
    isFetching: query.isFetching || currentPlanQuery.isFetching,
    error: query.error ?? currentPlanQuery.error ?? null,
    data: plan,
    plan,
    isPro: plan.isPro,
    refetch: async () => {
      await Promise.all([settingsQuery.refetch(), currentPlanQuery.refetch()]);
    },
  };
}
