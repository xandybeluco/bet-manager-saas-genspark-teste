import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  enrichBet,
  toNumber,
  normalizeExchangeSide,
  calculateLayLiability,
  type ExchangeSide,
} from '@/lib/calculations';
import type {
  Bet,
  Bookmaker,
  BookmakerAccount,
  Movement,
  Operation,
  Settings,
  ActivePlan,
  PlanCode,
} from '@/lib/types';

const keys = {
  bets: ['bets'] as const,
  bookmakers: ['bookmakers'] as const,
  bookmakerAccounts: ['bookmaker-accounts'] as const,
  movements: ['movements'] as const,
  settings: ['settings'] as const,
  operations: ['operations'] as const,
  activePlan: ['active-plan'] as const,
  operationDetails: ['operation-details'] as const,
};

type UserId = string;

type BetInput = Partial<Bet> & {
  outcome_key?: string | null;
  outcome_label?: string | null;
  exchange_side?: ExchangeSide | null;
  liability?: number | null;
  cashout_amount?: number | null;
};

type AddOperationPayload = {
  operation_date: string;
  event_name: string;
  sport?: string | null;
  notes?: string | null;
  bets: BetInput[];
};

type UpdateOperationPayload = {
  operation_id: string;
  operation_date: string;
  event_name: string;
  sport?: string | null;
  notes?: string | null;
  bets: BetInput[];
};

type PersistedBetRow = {
  user_id: string;
  operation_id: string | null;
  bet_date: string;
  bookmaker_id: string | null;
  bookmaker_name: string | null;
  bookmaker_account_id: string | null;
  event_name: string;
  sport: string | null;
  market: string | null;
  operation_type: string;
  stake: number;
  odds: number;
  boosted_percentage: number;
  boosted_odds: number;
  exchange_commission: number;
  is_exchange: boolean;
  exchange_side: ExchangeSide | null;
  liability: number;
  cashout_amount: number | null;
  result: Bet['result'];
  gross_return: number;
  net_profit: number;
  notes: string | null;
  outcome_key: string | null;
  outcome_label: string | null;
};

type ActivePlanRpcRow = ActivePlan;

export type SaasPlanCode = PlanCode;

export type SaasSettings = Settings & {
  plan: SaasPlanCode;
  subscription_status: string;
  plan_name: string;
  limits: {
    max_operations: number | null;
    max_bets_per_month: number | null;
    max_bets_per_operation: number | null;
    max_bookmakers: number | null;
    max_bookmaker_accounts: number | null;
  };
  usage: {
    operations_used: number;
    operations_remaining: number | null;
    bets_used: number;
    bets_remaining: number | null;
    bookmakers_used: number;
    bookmakers_remaining: number | null;
    bookmaker_accounts_used: number;
    bookmaker_accounts_remaining: number | null;
  };
  features: {
    reports_enabled: boolean;
    advanced_reports_enabled: boolean;
    export_enabled: boolean;
    multi_launch: boolean;
  };
  raw_plan: ActivePlanRpcRow | null;
};

function requireUserId(userId?: string | null): string {
  if (!userId) {
    throw new Error('Usuário não autenticado.');
  }

  return userId;
}

function getMonthRange(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1).toISOString().slice(0, 10);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString().slice(0, 10);

  return { start, end };
}

function buildUserScopedQueryKey(baseKey: readonly string[], userId?: string | null) {
  return [...baseKey, userId ?? 'anonymous'];
}

function buildOperationDetailsQueryKey(operationId?: string, userId?: string | null) {
  return [...keys.operationDetails, operationId ?? 'unknown', userId ?? 'anonymous'];
}

function invalidateMany(qc: QueryClient, queryKeys: readonly (readonly string[])[]) {
  queryKeys.forEach((queryKey) => {
    qc.invalidateQueries({ queryKey });
  });
}

function invalidateBookmakerRelated(qc: QueryClient) {
  invalidateMany(qc, [
    keys.bookmakers,
    keys.bookmakerAccounts,
    keys.bets,
    keys.movements,
    keys.operations,
    keys.settings,
    keys.activePlan,
  ]);
}

function invalidateBetRelated(qc: QueryClient) {
  invalidateMany(qc, [
    keys.bets,
    keys.operations,
    keys.bookmakers,
    keys.bookmakerAccounts,
    keys.settings,
    keys.activePlan,
  ]);
}

function invalidateOperationRelated(qc: QueryClient) {
  invalidateMany(qc, [
    keys.operations,
    keys.bets,
    keys.bookmakers,
    keys.bookmakerAccounts,
    keys.movements,
    keys.settings,
    keys.activePlan,
  ]);
}

function normalizeBookmaker(row: Partial<Bookmaker>): Bookmaker {
  return {
    id: String(row.id || ''),
    user_id: row.user_id ?? '',
    name: row.name || '',
    color: row.color ?? null,
    notes: row.notes ?? null,
    is_active: row.is_active ?? true,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
    slug: row.slug ?? null,
    balance: toNumber((row as Bookmaker & { balance?: number | null }).balance, 0),
    logo_url: row.logo_url ?? null,
    website_url: row.website_url ?? null,
    is_exchange: row.is_exchange ?? false,
    exchange_commission_default: toNumber(row.exchange_commission_default, 0),
  };
}

function normalizeBookmakerAccount(row: Partial<BookmakerAccount>): BookmakerAccount {
  const accountName = row.account_name ?? row.name ?? '';

  return {
    id: String(row.id || ''),
    user_id: row.user_id ?? '',
    bookmaker_id: row.bookmaker_id ?? '',
    account_name: accountName,
    name: accountName,
    balance: toNumber(row.balance, 0),
    notes: row.notes ?? null,
    is_active: row.is_active ?? true,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
    bookmaker_name: row.bookmaker_name ?? null,
    initial_balance: row.initial_balance ?? null,
    currency: row.currency ?? null,
  };
}

function normalizeMovement(row: Partial<Movement>): Movement {
  return {
    id: String(row.id || ''),
    user_id: row.user_id ?? '',
    bookmaker_id: row.bookmaker_id ?? null,
    bookmaker_account_id: row.bookmaker_account_id ?? null,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
    movement_date: row.movement_date || new Date().toISOString().slice(0, 10),
    bookmaker_name: row.bookmaker_name ?? null,
    type: (row.type || 'deposit') as Movement['type'],
    amount: toNumber(row.amount, 0),
    notes: row.notes ?? null,
    description: row.description ?? row.notes ?? null,
    reference_id: row.reference_id ?? null,
    metadata: row.metadata ?? null,
  };
}

function normalizeSettings(row: Partial<Settings>): Settings {
  return {
    id: String(row.id || ''),
    user_id: row.user_id ?? '',
    exchange_commission: toNumber(row.exchange_commission, 4.5),
    default_boost_25: toNumber(row.default_boost_25, 25),
    default_boost_30: toNumber(row.default_boost_30, 30),
    default_boost_50: toNumber(row.default_boost_50, 50),
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

async function fetchBets(userId: UserId): Promise<Bet[]> {
  const { data, error } = await supabase
    .from('bets')
    .select('*')
    .eq('user_id', userId)
    .order('bet_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((row) => enrichBet(row as Bet)) as Bet[];
}

async function fetchOperations(userId: UserId): Promise<Operation[]> {
  const { data, error } = await supabase
    .from('operations')
    .select('*')
    .eq('user_id', userId)
    .order('operation_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []) as Operation[];
}

async function fetchBookmakers(userId: UserId): Promise<Bookmaker[]> {
  const { data, error } = await supabase
    .from('bookmakers')
    .select('*')
    .eq('user_id', userId)
    .order('name');

  if (error) throw error;

  return (data || []).map((row) => normalizeBookmaker(row as Partial<Bookmaker>));
}

async function fetchBookmakerAccounts(userId: UserId): Promise<BookmakerAccount[]> {
  const { data, error } = await supabase
    .from('bookmaker_accounts')
    .select('*')
    .eq('user_id', userId)
    .order('account_name');

  if (error) throw error;

  return (data || []).map((row) =>
    normalizeBookmakerAccount(row as Partial<BookmakerAccount>),
  );
}

async function fetchMovements(userId: UserId): Promise<Movement[]> {
  const { data, error } = await supabase
    .from('movements')
    .select('*')
    .eq('user_id', userId)
    .order('movement_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((row) => normalizeMovement(row as Partial<Movement>));
}

async function fetchAppSettings(userId: UserId): Promise<Settings | null> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return normalizeSettings(data as Partial<Settings>);
}

async function fetchActivePlan(): Promise<ActivePlanRpcRow | null> {
  const { data, error } = await supabase.rpc('get_my_active_plan').maybeSingle();

  if (error) throw error;

  return (data as ActivePlanRpcRow | null) ?? null;
}

async function fetchUsageSnapshot(userId: UserId) {
  const { start, end } = getMonthRange();

  const [
    { count: operationsCount, error: operationsError },
    { count: betsCount, error: betsError },
    { count: bookmakersCount, error: bookmakersError },
    { count: bookmakerAccountsCount, error: bookmakerAccountsError },
  ] = await Promise.all([
    supabase
      .from('operations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('operation_date', start)
      .lte('operation_date', end),

    supabase
      .from('bets')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('bet_date', start)
      .lte('bet_date', end),

    supabase
      .from('bookmakers')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId),

    supabase
      .from('bookmaker_accounts')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId),
  ]);

  if (operationsError) throw operationsError;
  if (betsError) throw betsError;
  if (bookmakersError) throw bookmakersError;
  if (bookmakerAccountsError) throw bookmakerAccountsError;

  return {
    operations_used: operationsCount || 0,
    bets_used: betsCount || 0,
    bookmakers_used: bookmakersCount || 0,
    bookmaker_accounts_used: bookmakerAccountsCount || 0,
  };
}

function normalizePlanCode(planCode?: string | null): SaasPlanCode {
  return String(planCode || '').toLowerCase() === 'pro' ? 'pro' : 'free';
}

function getDefaultPlanConfig(plan: SaasPlanCode) {
  if (plan === 'pro') {
    return {
      plan_name: 'Pro',
      subscription_status: 'active',
      max_operations: null,
      max_bets_per_month: null,
      max_bets_per_operation: null,
      max_bookmakers: null,
      max_bookmaker_accounts: null,
      reports_enabled: true,
      advanced_reports_enabled: true,
      export_enabled: true,
      multi_launch: true,
    };
  }

  return {
    plan_name: 'Free',
    subscription_status: 'inactive',
    max_operations: 3,
    max_bets_per_month: 30,
    max_bets_per_operation: 2,
    max_bookmakers: 3,
    max_bookmaker_accounts: 5,
    reports_enabled: true,
    advanced_reports_enabled: false,
    export_enabled: false,
    multi_launch: false,
  };
}

async function fetchSaasSettings(userId: UserId): Promise<SaasSettings> {
  const [appSettings, activePlan, usage] = await Promise.all([
    fetchAppSettings(userId),
    fetchActivePlan(),
    fetchUsageSnapshot(userId),
  ]);

  const normalizedPlan = normalizePlanCode(activePlan?.plan_code);
  const defaults = getDefaultPlanConfig(normalizedPlan);

  const maxOperations = activePlan?.max_operations_per_month ?? defaults.max_operations;
  const maxBetsPerMonth = activePlan?.max_bets_per_month ?? defaults.max_bets_per_month;
  const maxBetsPerOperation =
    activePlan?.max_bets_per_operation ?? defaults.max_bets_per_operation;
  const maxBookmakers = activePlan?.max_bookmakers ?? defaults.max_bookmakers;
  const maxBookmakerAccounts =
    activePlan?.max_bookmaker_accounts ?? defaults.max_bookmaker_accounts;

  const operationsRemaining =
    maxOperations == null ? null : Math.max(maxOperations - usage.operations_used, 0);

  const betsRemaining =
    maxBetsPerMonth == null ? null : Math.max(maxBetsPerMonth - usage.bets_used, 0);

  const bookmakersRemaining =
    maxBookmakers == null ? null : Math.max(maxBookmakers - usage.bookmakers_used, 0);

  const bookmakerAccountsRemaining =
    maxBookmakerAccounts == null
      ? null
      : Math.max(maxBookmakerAccounts - usage.bookmaker_accounts_used, 0);

  return {
    ...(appSettings || normalizeSettings({ user_id: userId })),
    exchange_commission: toNumber(appSettings?.exchange_commission, 4.5),
    default_boost_25: toNumber(appSettings?.default_boost_25, 25),
    default_boost_30: toNumber(appSettings?.default_boost_30, 30),
    default_boost_50: toNumber(appSettings?.default_boost_50, 50),

    plan: normalizedPlan,
    plan_name: activePlan?.plan_name || defaults.plan_name,
    subscription_status: activePlan?.subscription_status || defaults.subscription_status,

    limits: {
      max_operations: maxOperations,
      max_bets_per_month: maxBetsPerMonth,
      max_bets_per_operation: maxBetsPerOperation,
      max_bookmakers: maxBookmakers,
      max_bookmaker_accounts: maxBookmakerAccounts,
    },

    usage: {
      operations_used: usage.operations_used,
      operations_remaining: operationsRemaining,
      bets_used: usage.bets_used,
      bets_remaining: betsRemaining,
      bookmakers_used: usage.bookmakers_used,
      bookmakers_remaining: bookmakersRemaining,
      bookmaker_accounts_used: usage.bookmaker_accounts_used,
      bookmaker_accounts_remaining: bookmakerAccountsRemaining,
    },

    features: {
      reports_enabled: activePlan?.reports_enabled ?? defaults.reports_enabled,
      advanced_reports_enabled:
        activePlan?.advanced_reports_enabled ?? defaults.advanced_reports_enabled,
      export_enabled: activePlan?.export_enabled ?? defaults.export_enabled,
      multi_launch: activePlan?.plan_code === 'pro' ? true : defaults.multi_launch,
    },

    raw_plan: activePlan,
  };
}

async function assertBookmakerLimit(userId: UserId) {
  const settings = await fetchSaasSettings(userId);

  if (settings.limits.max_bookmakers == null || settings.limits.max_bookmakers <= 0) {
    return;
  }

  const { count, error } = await supabase
    .from('bookmakers')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) throw error;

  if ((count || 0) >= settings.limits.max_bookmakers) {
    throw new Error(`Seu plano permite até ${settings.limits.max_bookmakers} casas cadastradas.`);
  }
}

async function assertBookmakerAccountLimit(userId: UserId) {
  const settings = await fetchSaasSettings(userId);

  if (
    settings.limits.max_bookmaker_accounts == null ||
    settings.limits.max_bookmaker_accounts <= 0
  ) {
    return;
  }

  const { count, error } = await supabase
    .from('bookmaker_accounts')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) throw error;

  if ((count || 0) >= settings.limits.max_bookmaker_accounts) {
    throw new Error(
      `Seu plano permite até ${settings.limits.max_bookmaker_accounts} contas de casas.`,
    );
  }
}

async function assertAddOperationLimits(userId: UserId, betsCount: number) {
  const settings = await fetchSaasSettings(userId);

  if (
    settings.limits.max_operations != null &&
    settings.usage.operations_used >= settings.limits.max_operations
  ) {
    throw new Error(`Seu plano permite até ${settings.limits.max_operations} operações por mês.`);
  }

  if (
    settings.limits.max_bets_per_month != null &&
    settings.usage.bets_used + betsCount > settings.limits.max_bets_per_month
  ) {
    throw new Error(`Seu plano permite até ${settings.limits.max_bets_per_month} apostas por mês.`);
  }

  if (
    settings.limits.max_bets_per_operation != null &&
    betsCount > settings.limits.max_bets_per_operation
  ) {
    throw new Error(
      `Seu plano permite até ${settings.limits.max_bets_per_operation} apostas por operação.`,
    );
  }
}

async function assertUpdateOperationLimits(
  userId: UserId,
  operationId: string,
  nextBetsCount: number,
) {
  const settings = await fetchSaasSettings(userId);

  if (
    settings.limits.max_bets_per_operation != null &&
    nextBetsCount > settings.limits.max_bets_per_operation
  ) {
    throw new Error(
      `Seu plano permite até ${settings.limits.max_bets_per_operation} apostas por operação.`,
    );
  }

  const { data: currentBets, error } = await supabase
    .from('bets')
    .select('id')
    .eq('operation_id', operationId)
    .eq('user_id', userId);

  if (error) throw error;

  const currentBetCount = currentBets?.length || 0;
  const additionalBetsNeeded = Math.max(nextBetsCount - currentBetCount, 0);

  if (
    settings.limits.max_bets_per_month != null &&
    settings.usage.bets_used + additionalBetsNeeded > settings.limits.max_bets_per_month
  ) {
    throw new Error(`Seu plano permite até ${settings.limits.max_bets_per_month} apostas por mês.`);
  }
}

async function assertAddBetLimit(userId: UserId) {
  const settings = await fetchSaasSettings(userId);

  if (
    settings.limits.max_bets_per_month != null &&
    settings.usage.bets_used + 1 > settings.limits.max_bets_per_month
  ) {
    throw new Error(`Seu plano permite até ${settings.limits.max_bets_per_month} apostas por mês.`);
  }
}

function prepareBetForPersist(rawBet: BetInput) {
  const exchangeSide = normalizeExchangeSide(rawBet.exchange_side);
  const isExchange = Boolean(rawBet.is_exchange);

  const liability =
    isExchange && exchangeSide === 'lay'
      ? toNumber(
          rawBet.liability,
          calculateLayLiability(toNumber(rawBet.stake), toNumber(rawBet.odds)),
        )
      : 0;

  const cashoutAmount = toNumber(rawBet.cashout_amount, Number.NaN);

  return enrichBet({
    ...rawBet,
    is_exchange: isExchange,
    exchange_side: isExchange ? exchangeSide : null,
    liability,
    cashout_amount: Number.isFinite(cashoutAmount)
      ? Number(cashoutAmount.toFixed(2))
      : null,
  });
}

function buildBetRow(
  userId: UserId,
  bet: ReturnType<typeof prepareBetForPersist>,
  input?: BetInput,
): PersistedBetRow {
  return {
    user_id: userId,
    operation_id: bet.operation_id || null,
    bet_date: bet.bet_date || new Date().toISOString().slice(0, 10),
    bookmaker_id: bet.bookmaker_id || null,
    bookmaker_name: bet.bookmaker_name || null,
    bookmaker_account_id: bet.bookmaker_account_id || null,
    event_name: bet.event_name || '',
    sport: bet.sport || null,
    market: bet.market || null,
    operation_type: bet.operation_type || 'simple_bet',
    stake: bet.stake,
    odds: bet.odds,
    boosted_percentage: bet.boosted_percentage,
    boosted_odds: bet.boosted_odds,
    exchange_commission: bet.exchange_commission,
    is_exchange: Boolean(bet.is_exchange),
    exchange_side: bet.exchange_side ?? null,
    liability: toNumber(bet.liability, 0),
    cashout_amount: bet.cashout_amount ?? null,
    result: bet.result || 'pending',
    gross_return: bet.gross_return,
    net_profit: bet.net_profit,
    notes: bet.notes ?? null,
    outcome_key: input?.outcome_key || null,
    outcome_label: input?.outcome_label || null,
  };
}

function buildOperationBetRows(params: {
  userId: UserId;
  operationId: string;
  operationDate: string;
  eventName: string;
  sport?: string | null;
  operationNotes?: string | null;
  bets: BetInput[];
}) {
  const { userId, operationId, operationDate, eventName, sport, operationNotes, bets } = params;

  return bets.map((item) => {
    const prepared = prepareBetForPersist({
      ...item,
      user_id: userId,
      operation_id: operationId,
      bet_date: operationDate,
      event_name: eventName,
      sport: sport || null,
      notes: item.notes ?? operationNotes ?? null,
    });

    return buildBetRow(userId, prepared, item);
  });
}

async function insertOperationWithBets(userId: UserId, payload: AddOperationPayload) {
  await assertAddOperationLimits(userId, payload.bets.length);

  const { data: operation, error: operationError } = await supabase
    .from('operations')
    .insert({
      user_id: userId,
      operation_date: payload.operation_date,
      event_name: payload.event_name,
      sport: payload.sport || null,
      notes: payload.notes || null,
    })
    .select()
    .single();

  if (operationError) throw operationError;

  const rows = buildOperationBetRows({
    userId,
    operationId: operation.id,
    operationDate: payload.operation_date,
    eventName: payload.event_name,
    sport: payload.sport,
    operationNotes: payload.notes,
    bets: payload.bets,
  });

  const { error: betsError } = await supabase.from('bets').insert(rows);

  if (betsError) throw betsError;

  return operation;
}

async function updateOperationWithBets(userId: UserId, payload: UpdateOperationPayload) {
  await assertUpdateOperationLimits(userId, payload.operation_id, payload.bets.length);

  const { error: operationError } = await supabase
    .from('operations')
    .update({
      operation_date: payload.operation_date,
      event_name: payload.event_name,
      sport: payload.sport || null,
      notes: payload.notes || null,
    })
    .eq('id', payload.operation_id)
    .eq('user_id', userId);

  if (operationError) throw operationError;

  const { error: deleteError } = await supabase
    .from('bets')
    .delete()
    .eq('operation_id', payload.operation_id)
    .eq('user_id', userId);

  if (deleteError) throw deleteError;

  const rows = buildOperationBetRows({
    userId,
    operationId: payload.operation_id,
    operationDate: payload.operation_date,
    eventName: payload.event_name,
    sport: payload.sport,
    operationNotes: payload.notes,
    bets: payload.bets,
  });

  const { error: insertError } = await supabase.from('bets').insert(rows);

  if (insertError) throw insertError;

  return { id: payload.operation_id };
}

function useAuthenticatedQuery<T>(
  queryKey: readonly string[],
  queryFn: (userId: UserId) => Promise<T>,
) {
  const { user } = useAuth();

  return useQuery({
    queryKey: buildUserScopedQueryKey(queryKey, user?.id),
    queryFn: () => queryFn(requireUserId(user?.id)),
    enabled: !!user?.id,
  });
}

export function useBookmakers() {
  return useAuthenticatedQuery(keys.bookmakers, fetchBookmakers);
}

export function useBookmakerAccounts() {
  return useAuthenticatedQuery(keys.bookmakerAccounts, fetchBookmakerAccounts);
}

export function useBets() {
  return useAuthenticatedQuery(keys.bets, fetchBets);
}

export function useOperations() {
  return useAuthenticatedQuery(keys.operations, fetchOperations);
}

export function useMovements() {
  return useAuthenticatedQuery(keys.movements, fetchMovements);
}

export function useSettings() {
  const { user } = useAuth();

  return useQuery({
    queryKey: buildUserScopedQueryKey(keys.settings, user?.id),
    queryFn: () => fetchSaasSettings(requireUserId(user?.id)),
    enabled: !!user?.id,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}

export function useActivePlan() {
  const { user } = useAuth();

  return useQuery({
    queryKey: buildUserScopedQueryKey(keys.activePlan, user?.id),
    queryFn: fetchActivePlan,
    enabled: !!user?.id,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}

export function useAddBookmaker() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { name: string; color?: string; notes?: string | null }) => {
      const userId = requireUserId(user?.id);

      await assertBookmakerLimit(userId);

      const { data, error } = await supabase
        .from('bookmakers')
        .insert({
          user_id: userId,
          name: payload.name,
          color: payload.color || null,
          notes: payload.notes || null,
        })
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [keys.bookmakers, keys.settings, keys.activePlan]);
    },
  });
}

export function useAddBookmakerAccount() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      bookmaker_id: string;
      account_name: string;
      balance?: number;
      notes?: string | null;
    }) => {
      const userId = requireUserId(user?.id);

      await assertBookmakerAccountLimit(userId);

      const { data, error } = await supabase
        .from('bookmaker_accounts')
        .insert({
          user_id: userId,
          bookmaker_id: payload.bookmaker_id,
          account_name: payload.account_name,
          balance: toNumber(payload.balance, 0),
          notes: payload.notes || null,
        })
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [keys.bookmakerAccounts, keys.bookmakers, keys.settings, keys.activePlan]);
    },
  });
}

export function useUpdateBookmakerAccount() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      id: string;
      bookmaker_id: string;
      account_name: string;
      balance?: number;
      notes?: string | null;
    }) => {
      const userId = requireUserId(user?.id);

      const { data, error } = await supabase
        .from('bookmaker_accounts')
        .update({
          bookmaker_id: payload.bookmaker_id,
          account_name: payload.account_name,
          balance: toNumber(payload.balance, 0),
          notes: payload.notes || null,
        })
        .eq('id', payload.id)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [
        keys.bookmakerAccounts,
        keys.bookmakers,
        keys.bets,
        keys.movements,
        keys.settings,
        keys.activePlan,
      ]);
    },
  });
}

export function useDeleteBookmaker() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const userId = requireUserId(user?.id);

      const { error } = await supabase
        .from('bookmakers')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      invalidateBookmakerRelated(qc);
    },
  });
}

export function useDeleteBookmakerAccount() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const userId = requireUserId(user?.id);

      const { error } = await supabase
        .from('bookmaker_accounts')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      invalidateMany(qc, [
        keys.bookmakerAccounts,
        keys.bets,
        keys.movements,
        keys.bookmakers,
        keys.settings,
        keys.activePlan,
      ]);
    },
  });
}

export function useAddOperation() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: AddOperationPayload) => {
      const userId = requireUserId(user?.id);
      return insertOperationWithBets(userId, payload);
    },
    onSuccess: () => {
      invalidateOperationRelated(qc);
    },
  });
}

export function useUpdateOperation() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: UpdateOperationPayload) => {
      const userId = requireUserId(user?.id);
      return updateOperationWithBets(userId, payload);
    },
    onSuccess: () => {
      invalidateOperationRelated(qc);
    },
  });
}

export function useOperationDetails(operationId?: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: buildOperationDetailsQueryKey(operationId, user?.id),
    enabled: !!user?.id && !!operationId,
    queryFn: async () => {
      const userId = requireUserId(user?.id);

      if (!operationId) {
        throw new Error('Operação não informada.');
      }

      const [{ data: operation, error: operationError }, { data: bets, error: betsError }] =
        await Promise.all([
          supabase
            .from('operations')
            .select('*')
            .eq('id', operationId)
            .eq('user_id', userId)
            .single(),

          supabase
            .from('bets')
            .select('*')
            .eq('operation_id', operationId)
            .eq('user_id', userId)
            .order('created_at', { ascending: true }),
        ]);

      if (operationError) throw operationError;
      if (betsError) throw betsError;

      return {
        operation: operation as Operation,
        bets: (bets || []).map((row) => enrichBet(row as Bet)) as Bet[],
      };
    },
  });
}

export function useAddBet() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: BetInput) => {
      const userId = requireUserId(user?.id);

      await assertAddBetLimit(userId);

      const bet = prepareBetForPersist({
        ...payload,
        user_id: userId,
      });

      const insertPayload = buildBetRow(userId, bet, payload);

      const { data, error } = await supabase
        .from('bets')
        .insert(insertPayload)
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateBetRelated(qc);
    },
  });
}

export function useUpdateBetResult() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (
      payload: Pick<Bet, 'id' | 'result'> &
        Partial<Bet> & {
          cashout_amount?: number | null;
        },
    ) => {
      const userId = requireUserId(user?.id);

      const { data: currentBet, error: fetchError } = await supabase
        .from('bets')
        .select('*')
        .eq('id', payload.id)
        .eq('user_id', userId)
        .single();

      if (fetchError) throw fetchError;

      const merged = {
        ...(currentBet as Bet),
        ...payload,
      };

      const updated = prepareBetForPersist(merged);

      const { data, error } = await supabase
        .from('bets')
        .update({
          result: updated.result,
          gross_return: updated.gross_return,
          net_profit: updated.net_profit,
          exchange_side: updated.exchange_side ?? null,
          liability: updated.liability ?? 0,
          cashout_amount: updated.cashout_amount ?? null,
          bookmaker_account_id: updated.bookmaker_account_id || null,
        })
        .eq('id', updated.id)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [
        keys.bets,
        keys.operations,
        keys.bookmakers,
        keys.bookmakerAccounts,
        keys.settings,
        keys.activePlan,
      ]);
    },
  });
}

export function useDeleteBet() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const userId = requireUserId(user?.id);

      const { error } = await supabase
        .from('bets')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      invalidateBetRelated(qc);
    },
  });
}

export function useAddMovement() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: Partial<Movement>) => {
      const userId = requireUserId(user?.id);

      const { data, error } = await supabase
        .from('movements')
        .insert({
          user_id: userId,
          movement_date: payload.movement_date,
          bookmaker_id: payload.bookmaker_id || null,
          bookmaker_name: payload.bookmaker_name || null,
          bookmaker_account_id: payload.bookmaker_account_id || null,
          type: payload.type,
          amount: toNumber(payload.amount, 0),
          notes: payload.notes || null,
        })
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [
        keys.movements,
        keys.bookmakers,
        keys.bookmakerAccounts,
        keys.settings,
      ]);
    },
  });
}

export function useDeleteMovement() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const userId = requireUserId(user?.id);

      const { error } = await supabase
        .from('movements')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      invalidateMany(qc, [
        keys.movements,
        keys.bookmakers,
        keys.bookmakerAccounts,
        keys.settings,
      ]);
    },
  });
}

export function useSaveSettings() {
  const { user } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (payload: Partial<Settings>) => {
      const userId = requireUserId(user?.id);

      const { data, error } = await supabase
        .from('app_settings')
        .upsert(
          {
            user_id: userId,
            exchange_commission: toNumber(payload.exchange_commission, 4.5),
            default_boost_25: toNumber(payload.default_boost_25, 25),
            default_boost_30: toNumber(payload.default_boost_30, 30),
            default_boost_50: toNumber(payload.default_boost_50, 50),
          },
          { onConflict: 'user_id' },
        )
        .select()
        .single();

      if (error) throw error;

      return data;
    },
    onSuccess: () => {
      invalidateMany(qc, [keys.settings, keys.activePlan]);
    },
  });
}