// client/src/lib/types.ts

export type PlanCode = 'free' | 'pro';

export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'cancelled'
  | 'expired';

export type BillingProvider = 'stripe' | 'manual' | 'none' | string;

export type BillingCycle = 'monthly' | 'yearly';

export type BetStatus =
  | 'pending'
  | 'green'
  | 'red'
  | 'cashout'
  | 'cancelled';

export type ExchangeSide = 'back' | 'lay';

export type BetOperationType =
  | 'simple_bet'
  | 'double_attempt'
  | 'odds_boost'
  | 'boosted'
  | 'freebet'
  | 'freebet_extraction'
  | 'arbitrage';

export type OperationStatus = 'open' | 'settled' | 'cancelled';

export type MovementType =
  | 'deposit'
  | 'withdraw'
  | 'adjustment'
  | 'bonus'
  | 'transfer_in'
  | 'transfer_out';

export type SportType =
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'esports'
  | 'baseball'
  | 'mma'
  | 'boxing'
  | 'other'
  | string;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export type Plan = {
  id: string;
  code: PlanCode | string;
  name: string;
  description: string | null;

  price_monthly: number;
  price_yearly: number;

  max_operations_per_month: number | null;
  max_bets_per_month: number | null;
  max_bets_per_operation: number | null;
  max_bookmakers: number | null;
  max_bookmaker_accounts: number | null;

  reports_enabled: boolean;
  advanced_reports_enabled: boolean;
  export_enabled: boolean;

  is_active: boolean;
  sort_order: number;

  created_at: string;
  updated_at: string;

  /**
   * Compat helpers para o frontend, caso alguma tela antiga ainda use isso.
   * Não existem fisicamente no banco.
   */
  price_cents?: number | null;
  currency?: string | null;
  billing_cycle?: BillingCycle | null;
};

export type Subscription = {
  id: string;
  user_id: string;

  plan_id: string;
  status: SubscriptionStatus;

  provider: BillingProvider | null;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;

  billing_cycle: BillingCycle;
  trial_ends_at: string | null;
  current_period_starts_at: string | null;
  current_period_ends_at: string | null;

  cancel_at_period_end: boolean;
  cancelled_at: string | null;

  billing_type: string | null;
  value: number | null;
  next_due_date: string | null;

  created_at: string;
  updated_at: string;
};

export type ActivePlan = {
  subscription_id: string | null;
  plan_id: string | null;

  plan_code: PlanCode | string;
  plan_name: string;

  subscription_status: SubscriptionStatus;
  provider: BillingProvider | null;
  billing_cycle: BillingCycle | null;

  current_period_starts_at: string | null;
  current_period_ends_at: string | null;

  cancel_at_period_end: boolean;
  cancelled_at: string | null;

  max_operations_per_month: number | null;
  max_bets_per_month: number | null;
  max_bets_per_operation: number | null;
  max_bookmakers: number | null;
  max_bookmaker_accounts: number | null;

  reports_enabled: boolean;
  advanced_reports_enabled: boolean;
  export_enabled: boolean;
};

export type Profile = {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  onboarding_completed: boolean;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
};

export type AppSettings = {
  id: string;
  user_id: string;

  exchange_commission: number;
  default_boost_25: number;
  default_boost_30: number;
  default_boost_50: number;

  created_at: string;
  updated_at: string;
};

/**
 * Alias para manter compatibilidade com hooks/componentes
 * que ainda importam `Settings`.
 */
export type Settings = AppSettings;

export type Bookmaker = {
  id: string;
  user_id: string;

  name: string;
  color: string | null;
  notes: string | null;
  is_active: boolean;

  created_at: string;
  updated_at: string;

  /**
   * Campos opcionais de compatibilidade/uso de UI.
   * Não existem fisicamente no schema atual.
   */
  slug?: string | null;
  balance?: number | null;
  logo_url?: string | null;
  website_url?: string | null;
  is_exchange?: boolean;
  exchange_commission_default?: number | null;
};

export type BookmakerAccount = {
  id: string;
  user_id: string;
  bookmaker_id: string;

  account_name: string;
  balance: number;
  notes: string | null;
  is_active: boolean;

  created_at: string;
  updated_at: string;

  /**
   * Campo denormalizado/computado usado pelo app em alguns pontos.
   */
  bookmaker_name?: string | null;

  /**
   * Alias de compatibilidade para telas antigas que usam `name`.
   */
  name?: string;
  initial_balance?: number | null;
  currency?: string | null;
};

export type Movement = {
  id: string;
  user_id: string;

  bookmaker_id: string | null;
  bookmaker_account_id: string | null;

  created_at: string;
  updated_at: string;

  movement_date: string;
  bookmaker_name: string | null;

  type: MovementType;
  amount: number;
  notes: string | null;

  /**
   * Compat com código mais antigo
   */
  description?: string | null;
  reference_id?: string | null;
  metadata?: JsonObject | null;
};

export type Operation = {
  id: string;
  user_id: string;

  operation_date: string;
  event_name: string;
  sport: string | null;
  operation_type: string | null;
  status: OperationStatus;
  notes: string | null;

  created_at: string;
  updated_at: string;

  /**
   * Campos calculados/compatíveis com telas mais ricas do frontend.
   * Não estão no schema base, mas podem ser compostos no app.
   */
  title?: string | null;
  description?: string | null;
  type?: string | null;

  total_stake?: number;
  total_liability?: number;
  total_gross_return?: number;
  total_net_profit?: number;

  expected_profit_min?: number | null;
  expected_profit_max?: number | null;

  settled_at?: string | null;
  metadata?: JsonObject | null;
};

export type Bet = {
  id: string;
  user_id: string;

  operation_id: string | null;
  bookmaker_id: string | null;
  bookmaker_account_id: string | null;

  created_at: string;
  updated_at: string;

  bet_date: string;
  bookmaker_name: string | null;
  event_name: string;
  sport: string | null;
  market: string | null;

  operation_type: BetOperationType;

  stake: number;
  odds: number;

  boosted_percentage: number;
  boosted_odds: number;

  exchange_commission: number;
  is_exchange: boolean;
  exchange_side: ExchangeSide | null;
  liability: number | null;

  result: BetStatus;
  gross_return: number;
  net_profit: number;

  cashout_amount: number | null;
  cashout_value: number | null;

  outcome_key: string | null;
  outcome_label: string | null;

  notes: string | null;
  settlement_notes: string | null;

  /**
   * Campos opcionais de compatibilidade para código legado
   * ou regras de cálculo mais avançadas no frontend.
   */
  is_freebet?: boolean;
  freebet_stake?: number | null;
  freebet_mode?: string | null;
  metadata?: JsonObject | null;
};

export type RpcGetMyActivePlanRow = ActivePlan;

export type CheckoutCreatePayload = {
  planCode: PlanCode;
};

export type CheckoutCreateResponse = {
  url: string;
};

export type StripeCheckoutMetadata = {
  user_id: string;
  plan_code: PlanCode;
};

export type UseActivePlanResult = ActivePlan | null;

export type BetInput = Partial<Bet> & {
  outcome_key?: string | null;
  outcome_label?: string | null;
  exchange_side?: ExchangeSide | null;
  liability?: number | null;
  cashout_amount?: number | null;
};

export type OperationWithBets = Operation & {
  bets: Bet[];
};

export type BookmakerAccountWithBookmaker = BookmakerAccount & {
  bookmaker?: Bookmaker | null;
};

export type PlanLimits = Pick<
  ActivePlan,
  | 'max_operations_per_month'
  | 'max_bets_per_month'
  | 'max_bookmakers'
  | 'max_bookmaker_accounts'
  | 'reports_enabled'
  | 'advanced_reports_enabled'
  | 'export_enabled'
>;

export type AppAccessSnapshot = {
  plan_code: PlanCode | string;
  subscription_status: SubscriptionStatus;
  limits: PlanLimits;
};

export function isPaidPlan(planCode: string | null | undefined): planCode is PlanCode {
  return planCode === 'pro';
}

export function isSubscriptionActive(
  status: SubscriptionStatus | null | undefined,
): status is Extract<SubscriptionStatus, 'trial' | 'active'> {
  return status === 'trial' || status === 'active';
}