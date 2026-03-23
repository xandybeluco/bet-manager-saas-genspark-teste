import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { usePlanGuard, type OperationPreset } from '@/hooks/usePlanGuard';
import {
  useAddOperation,
  useBookmakerAccounts,
  useBookmakers,
  useOperationDetails,
  useSettings,
  useUpdateOperation,
} from '@/hooks/useBetData';
import {
  calculateLayLiability,
  getBoostedOdds,
  getOperationTypeLabel,
  isFreebetExtraction,
  normalizeExchangeSide,
} from '@/lib/calculations';
import { brl, pct } from '@/lib/format';
import { calculateProjectedOperationResult } from '@/lib/projected-results';
import type { Bet } from '@/lib/types';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gauge,
  HelpCircle,
  Info,
  Layers3,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useLocation, useRoute } from 'wouter';

const today = new Date().toISOString().slice(0, 10);

type OutcomeOption = {
  key: string;
  label: string;
};

type MarketPreset = {
  id: string;
  label: string;
  market: string;
  outcomes: OutcomeOption[];
};

const MARKET_PRESETS: MarketPreset[] = [
  {
    id: 'match_odds',
    label: 'Match Odds / 1x2',
    market: 'Match Odds',
    outcomes: [
      { key: 'home', label: 'Mandante' },
      { key: 'draw', label: 'Empate' },
      { key: 'away', label: 'Visitante' },
    ],
  },
  {
    id: 'moneyline',
    label: 'Moneyline',
    market: 'Moneyline',
    outcomes: [
      { key: 'home', label: 'Mandante' },
      { key: 'away', label: 'Visitante' },
    ],
  },
  {
    id: 'double_chance',
    label: 'Dupla Chance',
    market: 'Dupla Chance',
    outcomes: [
      { key: 'home_draw', label: 'Mandante ou Empate' },
      { key: 'home_away', label: 'Mandante ou Visitante' },
      { key: 'draw_away', label: 'Empate ou Visitante' },
    ],
  },
  {
    id: 'draw_no_bet',
    label: 'Empate Devolve / Draw No Bet',
    market: 'Draw No Bet',
    outcomes: [
      { key: 'home', label: 'Mandante' },
      { key: 'away', label: 'Visitante' },
    ],
  },
  {
    id: 'btts',
    label: 'Ambas Marcam',
    market: 'Ambas Marcam',
    outcomes: [
      { key: 'yes', label: 'Sim' },
      { key: 'no', label: 'Não' },
    ],
  },
  {
    id: 'over_under_25',
    label: 'Over/Under 2.5',
    market: 'Over/Under 2.5',
    outcomes: [
      { key: 'over_2_5', label: 'Over 2.5' },
      { key: 'under_2_5', label: 'Under 2.5' },
    ],
  },
  {
    id: 'over_under_generic',
    label: 'Over/Under (genérico)',
    market: 'Over/Under',
    outcomes: [
      { key: 'over', label: 'Over' },
      { key: 'under', label: 'Under' },
    ],
  },
];

type LaunchMode = 'single' | 'multi';

type BetAccountEntry = {
  id: string;
  bookmaker_account_id: string;
  stake: string;
};

type BetOperationType = Bet['operation_type'];
type BetExchangeSide = Extract<Bet['exchange_side'], 'back' | 'lay'>;
type BetFormResult = Exclude<Bet['result'], 'cashout'>;

type BetForm = {
  bookmaker_id: string;
  bookmaker_account_id: string;
  launch_mode: LaunchMode;
  account_entries: BetAccountEntry[];
  market_template: string;
  market: string;
  outcome_key: string;
  outcome_label: string;
  operation_type: BetOperationType;
  stake: string;
  odds: string;
  boosted_percentage: string;
  is_exchange: boolean;
  exchange_side: BetExchangeSide;
  result: BetFormResult;
  notes: string;
};

type ExpandedBet = {
  sourceIndex: number;
  bookmaker_id: string;
  bookmaker_account_id: string;
  market: string;
  outcome_key: string;
  outcome_label: string;
  operation_type: BetOperationType;
  stake: number;
  odds: number;
  boosted_percentage: number;
  is_exchange: boolean;
  exchange_side: BetExchangeSide;
  result: BetFormResult;
  notes: string;
};

type TutorialStep = {
  key: 'plan' | 'preset' | 'operation' | 'bets' | 'summary' | 'submit';
  title: string;
  description: string;
};

type ValidationResult = { ok: true } | { ok: false; message: string };

type PresetCardItem = {
  key: OperationPreset;
  title: string;
  description: string;
  icon: ReactNode;
};

const PRESET_CARDS: PresetCardItem[] = [
  {
    key: 'simple_bet',
    title: 'Simples',
    description: 'Uma aposta direta, rápida e limpa para operações comuns.',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    key: 'arbitrage',
    title: 'Arbitragem',
    description: 'Múltiplas pontas para reduzir variação e travar melhor o resultado.',
    icon: <ArrowRightLeft className="h-4 w-4" />,
  },
  {
    key: 'double_attempt',
    title: 'Tentativa de Duplo',
    description: 'Cobertura em duas pontas da mesma operação.',
    icon: <Layers3 className="h-4 w-4" />,
  },
  {
    key: 'odds_boost',
    title: 'Odd aumentada',
    description: 'Ideal para promoções com boost e leitura rápida do ganho final.',
    icon: <TrendingUp className="h-4 w-4" />,
  },
  {
    key: 'freebet_extraction',
    title: 'Freebet',
    description: 'Modelo voltado para saldo bônus e extração com menor exposição real.',
    icon: <Gauge className="h-4 w-4" />,
  },
];

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    key: 'plan',
    title: 'Seu plano e limites',
    description:
      'Aqui você vê seu plano, quantas operações ainda pode criar e o máximo de apostas permitido por operação.',
  },
  {
    key: 'preset',
    title: 'Modelo rápido',
    description:
      'Escolha um tipo de operação para acelerar o lançamento. Arbitragem e Tentativa de Duplo montam mais de uma ponta.',
  },
  {
    key: 'operation',
    title: 'Dados gerais',
    description:
      'Preencha data, esporte, evento e observações. Isso vira o cabeçalho da operação.',
  },
  {
    key: 'bets',
    title: 'Montagem das apostas',
    description:
      'Aqui você define casa, conta, stake, odd, mercado, cenário, bolsa, boost e observações de cada ponta.',
  },
  {
    key: 'summary',
    title: 'Resumo e projeção',
    description:
      'Confira stake total, exposição, lucro projetado e cenário mínimo antes de salvar.',
  },
  {
    key: 'submit',
    title: 'Salvar com segurança',
    description:
      'Ao salvar, a tela valida limites do plano, consistência dos dados e compatibilidade do multi launch.',
  },
];

const createAccountEntry = (): BetAccountEntry => ({
  id: Math.random().toString(36).slice(2, 11),
  bookmaker_account_id: '',
  stake: '',
});

const emptyBet = (operationType: BetOperationType = 'simple_bet'): BetForm => ({
  bookmaker_id: '',
  bookmaker_account_id: '',
  launch_mode: 'single',
  account_entries: [createAccountEntry()],
  market_template: '',
  market: '',
  outcome_key: '',
  outcome_label: '',
  operation_type: operationType,
  stake: '',
  odds: '',
  boosted_percentage: operationType === 'odds_boost' ? '25' : '0',
  is_exchange: false,
  exchange_side: 'back',
  result: 'pending',
  notes: '',
});

function classNames(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function getMarketPresetById(id: string) {
  return MARKET_PRESETS.find((item) => item.id === id) || null;
}

function detectMarketPresetIdFromText(market: string) {
  const text = normalizeText(market);

  if (!text) return '';

  if (text.includes('match odds') || text.includes('1x2') || text.includes('resultado final')) {
    return 'match_odds';
  }

  if (text.includes('moneyline') || text === 'ml') {
    return 'moneyline';
  }

  if (text.includes('dupla chance') || text.includes('double chance')) {
    return 'double_chance';
  }

  if (text.includes('draw no bet') || text.includes('empate devolve') || text.includes('dnb')) {
    return 'draw_no_bet';
  }

  if (text.includes('ambas marcam') || text.includes('both teams to score') || text.includes('btts')) {
    return 'btts';
  }

  if (text.includes('over/under 2.5') || text.includes('over 2.5') || text.includes('under 2.5')) {
    return 'over_under_25';
  }

  if (text.includes('over/under') || text.includes('over') || text.includes('under')) {
    return 'over_under_generic';
  }

  return '';
}

function getEffectiveMarketPresetId(bet: BetForm) {
  if (bet.market_template && bet.market_template !== 'custom') return bet.market_template;
  return detectMarketPresetIdFromText(bet.market);
}

function getOutcomeOptionsForBet(bet: BetForm) {
  const presetId = getEffectiveMarketPresetId(bet);
  return getMarketPresetById(presetId)?.outcomes || [];
}

function hasAutomaticOutcomeOptions(bet: BetForm) {
  return getOutcomeOptionsForBet(bet).length > 0;
}

function createAutoBetsFromPreset(operationType: OperationPreset, marketPresetId: string): BetForm[] {
  const preset = getMarketPresetById(marketPresetId);

  if (!preset) {
    const count = operationType === 'arbitrage' ? 2 : operationType === 'double_attempt' ? 2 : 1;
    return Array.from({ length: count }, () => emptyBet(operationType));
  }

  return preset.outcomes.map((outcome) => ({
    ...emptyBet(operationType),
    market_template: preset.id,
    market: preset.market,
    outcome_key: outcome.key,
    outcome_label: outcome.label,
  }));
}

function expandBetsForSubmit(bets: BetForm[]): ExpandedBet[] {
  return bets.flatMap((bet, sourceIndex) => {
    const common = {
      sourceIndex,
      bookmaker_id: bet.bookmaker_id,
      market: bet.market.trim(),
      outcome_key: bet.outcome_key.trim(),
      outcome_label: bet.outcome_label.trim() || bet.outcome_key.trim(),
      operation_type: bet.operation_type,
      odds: Number(bet.odds || 0),
      boosted_percentage: Number(bet.boosted_percentage || 0),
      is_exchange: bet.is_exchange,
      exchange_side: bet.exchange_side,
      result: bet.result,
      notes: bet.notes.trim(),
    };

    if (bet.launch_mode === 'multi') {
      return bet.account_entries
        .filter((entry) => entry.bookmaker_account_id.trim() && Number(entry.stake || 0) > 0)
        .map((entry) => ({
          ...common,
          bookmaker_account_id: entry.bookmaker_account_id,
          stake: Number(entry.stake || 0),
        }));
    }

    return [
      {
        ...common,
        bookmaker_account_id: bet.bookmaker_account_id,
        stake: Number(bet.stake || 0),
      },
    ];
  });
}

function normalizeSavedResult(result: Bet['result'] | null | undefined): BetFormResult {
  if (result === 'green' || result === 'red' || result === 'cancelled') return result;
  return 'pending';
}

function mapSavedBetToForm(bet: Bet): BetForm {
  const normalizedExchangeSide = normalizeExchangeSide(bet.exchange_side);

  return {
    bookmaker_id: bet.bookmaker_id || '',
    bookmaker_account_id: bet.bookmaker_account_id || '',
    launch_mode: 'single',
    account_entries: [createAccountEntry()],
    market_template: detectMarketPresetIdFromText(bet.market || '') || '',
    market: bet.market || '',
    outcome_key: bet.outcome_key || '',
    outcome_label: bet.outcome_label || '',
    operation_type: (bet.operation_type as BetOperationType) || 'simple_bet',
    stake: String(bet.stake ?? ''),
    odds: String(bet.odds ?? ''),
    boosted_percentage: String(bet.boosted_percentage ?? 0),
    is_exchange: Boolean(bet.is_exchange),
    exchange_side: normalizedExchangeSide === 'lay' ? 'lay' : 'back',
    result: normalizeSavedResult(bet.result),
    notes: bet.notes || '',
  };
}

function getProjectedLabel(minNet: number, maxNet: number) {
  if (minNet > 0) return 'Green garantido';
  if (minNet < 0 && maxNet > 0) return 'Variável';
  if (maxNet <= 0) return 'Risco de red';
  return 'Neutro';
}

function limitText(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return Number.isFinite(value) ? String(value) : '∞';
}

function getHealthTone(minNet: number, maxNet: number) {
  if (minNet > 0) return 'success';
  if (minNet < 0 && maxNet > 0) return 'warning';
  if (maxNet <= 0) return 'danger';
  return 'info';
}

function validateOperationForm(params: {
  operation: {
    event_name: string;
  };
  bets: BetForm[];
  expandedBets: ExpandedBet[];
}): ValidationResult {
  const { operation, bets, expandedBets } = params;

  if (!operation.event_name.trim()) {
    return {
      ok: false,
      message: 'Informe o evento da operação.',
    };
  }

  const invalidTemplate = bets.find(
    (bet) =>
      !bet.bookmaker_id ||
      !bet.market.trim() ||
      !bet.outcome_key.trim() ||
      Number(bet.odds || 0) <= 1,
  );

  if (invalidTemplate) {
    return {
      ok: false,
      message: 'Preencha casa, mercado, lado/cenário e odd em todas as apostas.',
    };
  }

  const invalidExpandedBet = expandedBets.find(
    (bet) =>
      !bet.bookmaker_id ||
      !bet.bookmaker_account_id ||
      !bet.market.trim() ||
      !bet.outcome_key.trim() ||
      Number(bet.stake || 0) <= 0 ||
      Number(bet.odds || 0) <= 1,
  );

  if (invalidExpandedBet) {
    return {
      ok: false,
      message:
        'Preencha conta e stake válidas em todas as linhas. No multi launch, cada conta precisa ter stake própria.',
    };
  }

  const duplicatedAccountsInsideSameBet = bets.some((bet) => {
    if (bet.launch_mode !== 'multi') return false;
    const ids = bet.account_entries.map((entry) => entry.bookmaker_account_id).filter(Boolean);
    return new Set(ids).size !== ids.length;
  });

  if (duplicatedAccountsInsideSameBet) {
    return {
      ok: false,
      message: 'Você repetiu a mesma conta dentro do mesmo multi launch.',
    };
  }

  return { ok: true };
}

function buildOperationPayload(params: {
  operation: {
    operation_date: string;
    event_name: string;
    sport: string;
    notes: string;
  };
  expandedBets: ExpandedBet[];
  bookmakers: Array<{ id: string; name: string }>;
  commission: number;
}) {
  const { operation, expandedBets, bookmakers, commission } = params;

  return {
    operation_date: operation.operation_date,
    event_name: operation.event_name.trim(),
    sport: operation.sport.trim() || null,
    notes: operation.notes.trim() || null,
    bets: expandedBets.map((bet) => {
      const bookmaker = bookmakers.find((item) => item.id === bet.bookmaker_id);

      return {
        bookmaker_id: bet.bookmaker_id,
        bookmaker_name: bookmaker?.name || null,
        bookmaker_account_id: bet.bookmaker_account_id,
        market: bet.market.trim(),
        outcome_key: bet.outcome_key.trim(),
        outcome_label: bet.outcome_label.trim() || bet.outcome_key.trim(),
        operation_type: bet.operation_type,
        stake: Number(bet.stake || 0),
        odds: Number(bet.odds || 0),
        boosted_percentage: Number(bet.boosted_percentage || 0),
        exchange_commission: commission,
        is_exchange: bet.is_exchange,
        exchange_side: bet.is_exchange ? bet.exchange_side : null,
        result: bet.result,
        notes: bet.notes.trim() || null,
      };
    }),
  };
}

function UpgradeBanner({
  title,
  description,
  compact,
  onUpgrade,
}: {
  title: string;
  description: string;
  compact?: boolean;
  onUpgrade?: () => void;
}) {
  return (
    <div
      className={classNames(
        'rounded-2xl border border-amber-500/30 bg-amber-500/10',
        compact ? 'p-3 text-sm' : 'p-4',
      )}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-amber-500/15 p-2 text-amber-700">
            <Crown className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-amber-900">{title}</div>
            <p className="text-amber-800">{description}</p>
          </div>
        </div>

        {onUpgrade ? (
          <Button type="button" variant="outline" onClick={onUpgrade}>
            Ver plano PRO
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default function NewOperation() {
  const [, setLocation] = useLocation();
  const [isEditRoute, editParams] = useRoute('/operations/:id/edit');
  const operationId = isEditRoute ? editParams?.id : undefined;
  const isEditMode = Boolean(operationId);

  const { data: bookmakers = [] } = useBookmakers();
  const { data: bookmakerAccounts = [] } = useBookmakerAccounts();
  const { data: settings } = useSettings();
  const operationDetails = useOperationDetails(operationId);
  const addOperation = useAddOperation();
  const updateOperation = useUpdateOperation();

  const [operation, setOperation] = useState({
    operation_date: today,
    event_name: '',
    sport: 'Futebol',
    notes: '',
    operation_kind: 'simple_bet' as OperationPreset,
  });

  const [bets, setBets] = useState<BetForm[]>([emptyBet('simple_bet')]);
  const [tutorialPanelOpen, setTutorialPanelOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  const commission = settings?.exchange_commission || 4.5;

  useEffect(() => {
    if (!operationDetails.data) return;

    const { operation: savedOperation, bets: savedBets } = operationDetails.data;

    setOperation({
      operation_date: savedOperation.operation_date || today,
      event_name: savedOperation.event_name || '',
      sport: savedOperation.sport || 'Futebol',
      notes: savedOperation.notes || '',
      operation_kind: ((savedBets[0]?.operation_type as OperationPreset) || 'simple_bet'),
    });

    setBets(savedBets.length > 0 ? savedBets.map(mapSavedBetToForm) : [emptyBet('simple_bet')]);
  }, [operationDetails.data]);

  useEffect(() => {
    if (isEditMode || typeof window === 'undefined') return;

    const seen = window.localStorage.getItem('betmanager:new-operation-guide-seen');
    if (!seen) {
      setTutorialPanelOpen(true);
      setTutorialStep(0);
    }
  }, [isEditMode]);

  const expandedBets = useMemo(() => expandBetsForSubmit(bets), [bets]);
  const totalRowsUsed = expandedBets.length;
  const betTemplatesCount = bets.length;

  const {
  saas,
  canCreateOperation,
  canCreateBetsThisMonth,
  canUseMultiLaunch,
  isOverBetLimit,
  remainingBetSlots,
  blockingReason,
  upgradeMessage,
  canSubmitOperation,
  submitBlockMessage,
  planStatusTone,
  getBlockedMessage,
  getFeaturePermission,
  getPresetPermission,
  canUseBetType,
  canUseBoostValue,
    } = usePlanGuard({
  operationBetCount: totalRowsUsed,
  isEditMode,
  });

  const totals = useMemo(() => {
    return expandedBets.reduce(
      (acc, bet) => {
        const stake = Number(bet.stake || 0);
        const odds = Number(bet.odds || 0);
        const boost = Number(bet.boosted_percentage || 0);
        const boostedOdds = getBoostedOdds(odds, boost);
        const usesBonus = isFreebetExtraction(bet.operation_type);
        const isLay = bet.is_exchange && bet.exchange_side === 'lay';

        const layLiability = isLay ? calculateLayLiability(stake, odds) : 0;
        const realExposure = usesBonus ? 0 : isLay ? layLiability : stake;

        let projectedProfit = 0;

        if (stake > 0 && odds > 1) {
          if (isLay) {
            projectedProfit = stake * (1 - commission / 100);
          } else {
            const grossProfit = stake * (boostedOdds - 1);
            projectedProfit = bet.is_exchange ? grossProfit * (1 - commission / 100) : grossProfit;
          }
        }

        acc.totalStake += stake;
        acc.realExposure += realExposure;
        acc.projectedProfit += projectedProfit;
        acc.count += 1;

        if (bet.is_exchange) acc.exchangeCount += 1;
        if (usesBonus) acc.freebetCount += 1;
        if (Number(bet.boosted_percentage || 0) > 0) acc.boostedCount += 1;

        return acc;
      },
      {
        totalStake: 0,
        realExposure: 0,
        projectedProfit: 0,
        count: 0,
        exchangeCount: 0,
        freebetCount: 0,
        boostedCount: 0,
      },
    );
  }, [expandedBets, commission]);

  const projected = useMemo(() => {
    const entries = expandedBets
      .filter((bet) => Number(bet.stake || 0) > 0 && Number(bet.odds || 0) > 1)
      .map((bet, index) => {
        const stake = Number(bet.stake || 0);
        const odds = Number(bet.odds || 0);
        const boost = Number(bet.boosted_percentage || 0);
        const boostedOdds = getBoostedOdds(odds, boost);
        const freebetMode = isFreebetExtraction(bet.operation_type);

        return {
          id: `draft-${bet.sourceIndex}-${index}`,
          operation_id: 'draft-operation',
          outcome_key: bet.outcome_key.trim() || `outcome_${index + 1}`,
          outcome_label: bet.outcome_label.trim() || bet.market.trim() || `Cenário ${index + 1}`,
          side: bet.is_exchange ? bet.exchange_side : ('back' as const),
          stake,
          odds: bet.is_exchange && bet.exchange_side === 'lay' ? odds : boostedOdds,
          commission_pct: bet.is_exchange ? commission : 0,
          counts_as_exposure: !freebetMode,
        };
      });

    return calculateProjectedOperationResult(entries);
  }, [expandedBets, commission]);

  const currentTutorial = TUTORIAL_STEPS[Math.min(tutorialStep, TUTORIAL_STEPS.length - 1)];
  const multiLaunchPermission = getFeaturePermission('multiLaunch');
  const healthTone = getHealthTone(projected.min_net, projected.max_net);

  const operationSlotsProgress = useMemo(() => {
    const max = saas.limits.maxBetsPerOperation;
    if (!Number.isFinite(max) || !max || max <= 0) return 0;
    return Math.max(0, Math.min(100, (totalRowsUsed / max) * 100));
  }, [saas.limits.maxBetsPerOperation, totalRowsUsed]);

  const showPlanToast = (message?: string) => {
    toast.error(getBlockedMessage(message));
  };

  const goToUpgrade = () => {
  setLocation('/upgrade');
  };

  const goNextTutorialPanel = () => {
    if (tutorialStep >= TUTORIAL_STEPS.length - 1) {
      setTutorialPanelOpen(false);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('betmanager:new-operation-guide-seen', '1');
      }
      return;
    }
    setTutorialStep((prev) => prev + 1);
  };

  const goPrevTutorialPanel = () => {
    setTutorialStep((prev) => Math.max(prev - 1, 0));
  };

  const getAccountsForBookmaker = (bookmakerId: string) => {
    return bookmakerAccounts.filter((account) => account.bookmaker_id === bookmakerId);
  };

  const getAccountDisplayLabel = (accountId: string, bookmakerId: string) => {
    const account = bookmakerAccounts.find((item) => item.id === accountId);
    const bookmaker = bookmakers.find((item) => item.id === bookmakerId);

    if (!account) return '—';
    if (!bookmaker) return account.account_name;

    return `${bookmaker.name} #${account.account_name}`;
  };

  const updateBet = <K extends keyof BetForm>(index: number, field: K, value: BetForm[K]) => {
    setBets((prev) =>
      prev.map((bet, idx) => {
        if (idx !== index) return bet;

        const next: BetForm = { ...bet, [field]: value };

        if (field === 'bookmaker_id') {
          next.bookmaker_id = String(value);
          next.bookmaker_account_id = '';
          next.account_entries = [createAccountEntry()];
          next.launch_mode = 'single';
        }

        if (field === 'launch_mode') {
          const requestedMode = value as LaunchMode;

          if (requestedMode === 'multi' && !multiLaunchPermission.enabled) {
            showPlanToast(multiLaunchPermission.reason);
            return { ...bet, launch_mode: 'single' };
          }

          next.launch_mode = requestedMode;

          if (next.launch_mode === 'single') {
            next.account_entries =
              next.account_entries.length > 0 ? next.account_entries : [createAccountEntry()];
          } else {
            next.bookmaker_account_id = '';
            next.stake = '';
          }
        }

        if (field === 'operation_type') {
          const type = String(value) as BetOperationType;

          if (!canUseBetType(type)) {
            showPlanToast(getPresetPermission(type as OperationPreset).reason);
            return bet;
          }

          if (type !== 'odds_boost' && Number(next.boosted_percentage || 0) > 0) {
            next.boosted_percentage = '0';
          }

          if (type === 'odds_boost' && Number(next.boosted_percentage || 0) === 0) {
            next.boosted_percentage = String(settings?.default_boost_25 || 25);
          }
        }

        if (field === 'boosted_percentage') {
          if (!canUseBoostValue(String(value))) {
            showPlanToast('Boost manual disponível apenas no plano Pro.');
            return {
              ...bet,
              boosted_percentage: '0',
              operation_type: bet.operation_type === 'odds_boost' ? 'simple_bet' : bet.operation_type,
            };
          }
        }

        if (field === 'is_exchange' && !value) {
          next.exchange_side = 'back';
        }

        if (field === 'market_template') {
          const templateId = String(value);
          next.market_template = templateId;

          if (templateId && templateId !== 'custom') {
            const preset = getMarketPresetById(templateId);

            if (preset) {
              next.market = preset.market;

              const existingIsValid = preset.outcomes.some((item) => item.key === next.outcome_key);

              if (!existingIsValid) {
                next.outcome_key = '';
                next.outcome_label = '';
              }
            }
          }
        }

        if (field === 'market') {
          const marketText = String(value);
          next.market = marketText;

          if (!next.market_template || next.market_template === 'custom') {
            const detectedPreset = detectMarketPresetIdFromText(marketText);
            const preset = getMarketPresetById(detectedPreset);

            if (preset) {
              const existingIsValid = preset.outcomes.some((item) => item.key === next.outcome_key);

              if (!existingIsValid) {
                next.outcome_key = '';
                next.outcome_label = '';
              }
            }
          }
        }

        return next;
      }),
    );
  };

  const updateAccountEntry = (
    betIndex: number,
    entryId: string,
    field: keyof BetAccountEntry,
    value: string,
  ) => {
    setBets((prev) =>
      prev.map((bet, idx) => {
        if (idx !== betIndex) return bet;

        return {
          ...bet,
          account_entries: bet.account_entries.map((entry) =>
            entry.id === entryId ? { ...entry, [field]: value } : entry,
          ),
        };
      }),
    );
  };

  const addAccountEntry = (betIndex: number) => {
    if (!multiLaunchPermission.enabled) {
      showPlanToast(multiLaunchPermission.reason);
      return;
    }

    if (!canCreateBetsThisMonth) {
      showPlanToast('Você atingiu o limite mensal de apostas do seu plano.');
      return;
    }

    if (Number.isFinite(saas.limits.maxBetsPerOperation) && remainingBetSlots <= 0) {
      showPlanToast(
        `Seu plano ${saas.plan.toUpperCase()} permite até ${saas.limits.maxBetsPerOperation} apostas por operação.`,
      );
      return;
    }

    setBets((prev) =>
      prev.map((bet, idx) =>
        idx === betIndex
          ? {
              ...bet,
              account_entries: [...bet.account_entries, createAccountEntry()],
            }
          : bet,
      ),
    );
  };

  const removeAccountEntry = (betIndex: number, entryId: string) => {
    setBets((prev) =>
      prev.map((bet, idx) => {
        if (idx !== betIndex) return bet;

        const nextEntries =
          bet.account_entries.length === 1
            ? [createAccountEntry()]
            : bet.account_entries.filter((entry) => entry.id !== entryId);

        return {
          ...bet,
          account_entries: nextEntries,
        };
      }),
    );
  };

  const applySingleStakeToAll = (betIndex: number, stake: string) => {
    setBets((prev) =>
      prev.map((bet, idx) => {
        if (idx !== betIndex) return bet;

        return {
          ...bet,
          account_entries: bet.account_entries.map((entry) => ({
            ...entry,
            stake,
          })),
        };
      }),
    );
  };

  const applyOutcomeSelection = (index: number, outcomeKey: string) => {
    setBets((prev) =>
      prev.map((bet, idx) => {
        if (idx !== index) return bet;

        const options = getOutcomeOptionsForBet(bet);
        const selected = options.find((item) => item.key === outcomeKey);

        if (!selected) {
          return {
            ...bet,
            outcome_key: '',
            outcome_label: '',
          };
        }

        return {
          ...bet,
          outcome_key: selected.key,
          outcome_label: selected.label,
        };
      }),
    );
  };

  const addBetRow = (operationType?: BetOperationType) => {
    const nextType = (operationType || operation.operation_kind) as BetOperationType;

    if (!canCreateOperation) {
      showPlanToast('Você atingiu o limite de operações do seu plano.');
      return;
    }

    if (!canCreateBetsThisMonth) {
      showPlanToast('Você atingiu o limite mensal de apostas do seu plano.');
      return;
    }

    if (!canUseBetType(nextType)) {
      showPlanToast(getPresetPermission(nextType as OperationPreset).reason);
      return;
    }

    if (Number.isFinite(saas.limits.maxBetsPerOperation) && remainingBetSlots <= 0) {
      showPlanToast(
        `Limite do plano atingido: máximo de ${saas.limits.maxBetsPerOperation} apostas por operação.`,
      );
      return;
    }

    setBets((prev) => [...prev, emptyBet(nextType)]);
  };

  const removeBetRow = (index: number) => {
    setBets((prev) => {
      const next = prev.length === 1 ? prev : prev.filter((_, idx) => idx !== index);

      if (next.length === 1) {
        setOperation((current) => ({
          ...current,
          operation_kind:
            current.operation_kind === 'arbitrage' || current.operation_kind === 'double_attempt'
              ? 'simple_bet'
              : current.operation_kind,
        }));
      }

      return next;
    });
  };

  const applyPreset = (preset: OperationPreset) => {
    const permission = getPresetPermission(preset);

    if (!permission.enabled) {
      showPlanToast(permission.reason);
      return;
    }

    if (
      Number.isFinite(saas.limits.maxBetsPerOperation) &&
      saas.limits.maxBetsPerOperation === 1 &&
      (preset === 'arbitrage' || preset === 'double_attempt')
    ) {
      showPlanToast('Seu plano atual não comporta operações com múltiplas pontas.');
      return;
    }

    setOperation((prev) => ({ ...prev, operation_kind: preset }));

    if (preset === 'arbitrage' || preset === 'double_attempt') {
      const currentPresetId = getEffectiveMarketPresetId(bets[0] || emptyBet(preset));

      const nextBets = currentPresetId
        ? createAutoBetsFromPreset(preset, currentPresetId)
        : [emptyBet(preset), emptyBet(preset)];

      const maxBetsPerOperation = saas.limits.maxBetsPerOperation;

      if (
        maxBetsPerOperation != null &&
        Number.isFinite(maxBetsPerOperation) &&
        nextBets.length > maxBetsPerOperation
      ) {
        showPlanToast(
          `Seu plano ${saas.plan.toUpperCase()} permite até ${saas.limits.maxBetsPerOperation} apostas por operação.`,
        );
        return;
      }

      setBets(nextBets);
      return;
    }

    setBets([emptyBet(preset)]);
  };

  const applyMarketToBet = (index: number, templateId: string) => {
    setBets((prev) => {
      const currentOperationType = operation.operation_kind;

      if (
        (currentOperationType === 'arbitrage' || currentOperationType === 'double_attempt') &&
        templateId &&
        templateId !== 'custom'
      ) {
        const autoBets = createAutoBetsFromPreset(currentOperationType, templateId);
        const maxBetsPerOperation = saas.limits.maxBetsPerOperation;

        if (
          maxBetsPerOperation != null &&
          Number.isFinite(maxBetsPerOperation) &&
          autoBets.length > maxBetsPerOperation
        ) {
          showPlanToast(
            `Seu plano ${saas.plan.toUpperCase()} não permite esse número de apostas na mesma operação.`,
          );
          return prev;
        }

        return autoBets;
      }

      return prev.map((bet, idx) => {
        if (idx !== index) return bet;

        if (templateId === 'custom') {
          return {
            ...bet,
            market_template: 'custom',
            market: '',
            outcome_key: '',
            outcome_label: '',
          };
        }

        const preset = getMarketPresetById(templateId);
        if (!preset) return bet;

        return {
          ...bet,
          market_template: templateId,
          market: preset.market,
          outcome_key: '',
          outcome_label: '',
        };
      });
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!canSubmitOperation) {
      toast.error(submitBlockMessage || getBlockedMessage());
      return;
    }

    if (
  Number.isFinite(saas.limits.maxBetsPerOperation) &&
  expandedBets.length > (saas.limits.maxBetsPerOperation ?? 0)
) {
  toast.error(
    `Sua operação excede o limite de ${saas.limits.maxBetsPerOperation} apostas por operação.`,
  );
  return;
}

if (
  saas.usage.betsRemainingThisMonth !== null &&
  expandedBets.length > saas.usage.betsRemainingThisMonth
) {
  toast.error('Esta operação excede o saldo mensal de apostas disponível no seu plano.');
  return;
}

    const hasForbiddenPreset = bets.some((bet) => !canUseBetType(bet.operation_type));
    if (hasForbiddenPreset) {
      toast.error(getBlockedMessage('Existe um tipo de aposta não disponível no seu plano.'));
      return;
    }

    const hasForbiddenBoost = bets.some(
      (bet) => Number(bet.boosted_percentage || 0) > 0 && !canUseBoostValue(bet.boosted_percentage),
    );
    if (hasForbiddenBoost) {
      toast.error(getBlockedMessage('Boost manual disponível apenas no plano Pro.'));
      return;
    }

    const validation = validateOperationForm({
      operation,
      bets,
      expandedBets,
    });

    if (!validation.ok) {
      toast.error(validation.message);
      return;
    }

    const payload = buildOperationPayload({
      operation,
      expandedBets,
      bookmakers,
      commission,
    });

    try {
      if (isEditMode && operationId) {
        await updateOperation.mutateAsync({
          operation_id: operationId,
          ...payload,
        });
        toast.success('Operação atualizada com sucesso.');
      } else {
        await addOperation.mutateAsync(payload);
        toast.success('Operação salva com sucesso.');
      }

      setLocation('/operations');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro ao salvar operação.';
      toast.error(message);
    }
  };

  if (isEditMode && operationDetails.isLoading) {
    return (
      <DashboardLayout>
        <div className="p-6">Carregando operação...</div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    {saas.plan === 'pro' ? (
                      <Crown className="h-5 w-5 text-amber-500" />
                    ) : (
                      <Lock className="h-5 w-5 text-muted-foreground" />
                    )}
                    Plano e limites
                  </CardTitle>
                  <CardDescription>
                    A tela respeita o plano ativo, avisa antes do erro e bloqueia excessos de forma consistente.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant={saas.plan === 'pro' ? 'default' : 'outline'}>
                    Plano {saas.plan.toUpperCase()}
                  </Badge>
                  <Badge variant="outline">
                    Máx. {limitText(saas.limits.maxBetsPerOperation)} apostas/operação
                  </Badge>
                  <Badge variant={canUseMultiLaunch ? 'default' : 'outline'}>
                    {canUseMultiLaunch ? 'Multi Launch liberado' : 'Multi Launch Pro'}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <MiniStat
                  label="Operações restantes"
                  value={
                    saas.usage.operationsRemaining === null
                      ? '—'
                      : String(saas.usage.operationsRemaining)
                  }
                  highlight={planStatusTone === 'success'}
                />
                <MiniStat
                  label="Apostas nesta operação"
                  value={String(totalRowsUsed)}
                  highlight={!isOverBetLimit}
                />
                <MiniStat
                  label="Slots restantes"
                  value={Number.isFinite(remainingBetSlots) ? String(remainingBetSlots) : '∞'}
                  highlight={!isOverBetLimit}
                />
                <MiniStat
                  label="Apostas restantes no mês"
                  value={
                    saas.usage.betsRemainingThisMonth === null
                      ? '—'
                      : String(saas.usage.betsRemainingThisMonth)
                  }
                  highlight={canCreateBetsThisMonth}
                />
              </div>

              {Number.isFinite(saas.limits.maxBetsPerOperation) && (
                <div className="rounded-xl border p-4">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="font-medium">Capacidade da operação atual</div>
                    <div className="text-muted-foreground">
                      {totalRowsUsed} de {saas.limits.maxBetsPerOperation} slots usados
                    </div>
                  </div>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={classNames(
                        'h-full rounded-full transition-all',
                        operationSlotsProgress >= 100
                          ? 'bg-red-500'
                          : operationSlotsProgress >= 75
                            ? 'bg-amber-500'
                            : 'bg-primary',
                      )}
                      style={{ width: `${operationSlotsProgress}%` }}
                    />
                  </div>

                  <div className="mt-2 text-xs text-muted-foreground">
                    {remainingBetSlots > 0
                      ? `Você ainda pode adicionar ${remainingBetSlots} aposta${remainingBetSlots > 1 ? 's' : ''} nesta operação.`
                      : 'Limite desta operação atingido.'}
                  </div>
                </div>
              )}

              {blockingReason && (
                <InlineNotice
                  tone={!canCreateOperation ? 'danger' : 'warning'}
                  title={!canCreateOperation ? 'Limite do plano atingido' : 'Atenção ao plano'}
                  description={blockingReason}
                />
              )}

              {!multiLaunchPermission.enabled && (
                <InlineNotice
                  tone="info"
                  title="Multi Launch bloqueado no Free"
                  description="O fluxo continua compatível com o sistema atual, mas o lançamento multi conta só é liberado no PRO."
                />
              )}

              {upgradeMessage && (
                <UpgradeBanner
                  title="Upgrade recomendado"
                  description={upgradeMessage}
                  onUpgrade={goToUpgrade}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <HelpCircle className="h-5 w-5" />
                    Guia da tela
                  </CardTitle>
                  <CardDescription>
                    Explicação rápida dos principais passos do lançamento.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setTutorialPanelOpen((prev) => !prev);
                      setTutorialStep(0);
                    }}
                  >
                    {tutorialPanelOpen ? 'Fechar guia' : 'Abrir guia'}
                  </Button>
                </div>
              </div>
            </CardHeader>

            {tutorialPanelOpen && (
              <CardContent className="space-y-4">
                <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                        Passo {tutorialStep + 1} de {TUTORIAL_STEPS.length}
                      </div>
                      <div className="mt-1 text-lg font-semibold text-blue-900">
                        {currentTutorial.title}
                      </div>
                      <p className="mt-2 text-sm text-blue-800">{currentTutorial.description}</p>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={goPrevTutorialPanel}
                        disabled={tutorialStep === 0}
                      >
                        <ChevronLeft className="mr-2 h-4 w-4" />
                        Voltar
                      </Button>

                      <Button type="button" onClick={goNextTutorialPanel}>
                        {tutorialStep === TUTORIAL_STEPS.length - 1 ? 'Concluir' : 'Próximo'}
                        {tutorialStep < TUTORIAL_STEPS.length - 1 && (
                          <ChevronRight className="ml-2 h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <HintCard
                    title="Fluxo ideal"
                    description="Escolha o modelo, preencha o evento, monte as apostas e revise a projeção antes de salvar."
                    icon={<Sparkles className="h-4 w-4" />}
                  />
                  <HintCard
                    title="Plano Free"
                    description="Mostra limites e bloqueia excessos antes do salvamento para evitar inconsistências."
                    icon={<Lock className="h-4 w-4" />}
                  />
                  <HintCard
                    title="Plano Pro"
                    description="Libera mais pontas, multi launch e operações mais robustas."
                    icon={<Crown className="h-4 w-4" />}
                  />
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{isEditMode ? 'Editar operação' : 'Nova operação'}</CardTitle>
              <CardDescription>
                Compatível com o sistema atual e preparado para SaaS com UX mais clara e bloqueios consistentes.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Info className="h-4 w-4" />
                    Modelo rápido da operação
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {PRESET_CARDS.map((preset) => {
                      const permission = getPresetPermission(preset.key);

                      return (
                        <PresetCard
                          key={preset.key}
                          title={preset.title}
                          description={preset.description}
                          icon={preset.icon}
                          active={operation.operation_kind === preset.key}
                          disabled={!permission.enabled}
                          badge={permission.badge}
                          onClick={() => applyPreset(preset.key)}
                        />
                      );
                    })}
                  </div>

                  {saas.plan !== 'pro' && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800">
                      Alguns modelos avançados aparecem bloqueados para deixar claro o que o plano Pro libera.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="Data da operação">
                    <Input
                      type="date"
                      value={operation.operation_date}
                      onChange={(e) =>
                        setOperation((prev) => ({ ...prev, operation_date: e.target.value }))
                      }
                    />
                  </Field>

                  <Field label="Esporte">
                    <Input
                      value={operation.sport}
                      onChange={(e) => setOperation((prev) => ({ ...prev, sport: e.target.value }))}
                    />
                  </Field>

                  <div className="md:col-span-2">
                    <Field label="Evento">
                      <Input
                        value={operation.event_name}
                        onChange={(e) =>
                          setOperation((prev) => ({ ...prev, event_name: e.target.value }))
                        }
                        placeholder="Ex: Real Madrid x Barcelona"
                      />
                    </Field>
                  </div>

                  <div className="md:col-span-2">
                    <Field label="Observações gerais da operação">
                      <Textarea
                        value={operation.notes}
                        onChange={(e) => setOperation((prev) => ({ ...prev, notes: e.target.value }))}
                        rows={3}
                      />
                    </Field>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">Apostas da operação</h2>
                      <p className="text-sm text-muted-foreground">
                        Cada aposta pode ser conta única ou multi launch, conforme seu plano.
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => addBetRow()}
                      disabled={
                        (Number.isFinite(saas.limits.maxBetsPerOperation) && remainingBetSlots <= 0) ||
                        !canCreateOperation ||
                        !canCreateBetsThisMonth
                      }
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Adicionar aposta
                    </Button>
                  </div>

                  {((Number.isFinite(saas.limits.maxBetsPerOperation) && remainingBetSlots <= 0) ||
                    !canCreateOperation ||
                    !canCreateBetsThisMonth) && (
                    <p className="text-sm text-amber-600">
                      {!canCreateOperation
                        ? 'Você atingiu o limite de operações do plano.'
                        : !canCreateBetsThisMonth
                          ? 'Você atingiu o limite mensal de apostas do plano.'
                          : `Limite de ${saas.limits.maxBetsPerOperation} apostas por operação atingido.`}
                    </p>
                  )}

                  {bets.map((bet, index) => {
                    const stake = Number(bet.stake || 0);
                    const odds = Number(bet.odds || 0);
                    const boost = Number(bet.boosted_percentage || 0);
                    const boostedOdds = getBoostedOdds(odds, boost);
                    const freebetMode = isFreebetExtraction(bet.operation_type);
                    const isBoosted = bet.operation_type === 'odds_boost' || boost > 0;
                    const outcomeOptions = getOutcomeOptionsForBet(bet);
                    const autoOutcome = hasAutomaticOutcomeOptions(bet);
                    const isLay = bet.is_exchange && bet.exchange_side === 'lay';
                    const layLiability = isLay ? calculateLayLiability(stake, odds) : 0;
                    const accountsForThisBookmaker = getAccountsForBookmaker(bet.bookmaker_id);

                    const multiSelectedCount = bet.account_entries.filter(
                      (entry) => entry.bookmaker_account_id && Number(entry.stake || 0) > 0,
                    ).length;

                    const multiStakeTotal = bet.account_entries.reduce(
                      (sum, entry) => sum + Number(entry.stake || 0),
                      0,
                    );

                    const previewStake = bet.launch_mode === 'multi' ? multiStakeTotal : stake;
                    const previewLiability = isLay
                      ? bet.launch_mode === 'multi'
                        ? bet.account_entries.reduce(
                            (sum, entry) =>
                              sum + calculateLayLiability(Number(entry.stake || 0), odds || 0),
                            0,
                          )
                        : layLiability
                      : 0;

                    const projectedProfit =
                      previewStake > 0 && odds > 1
                        ? isLay
                          ? previewStake * (1 - commission / 100)
                          : previewStake *
                            (boostedOdds - 1) *
                            (bet.is_exchange ? 1 - commission / 100 : 1)
                        : 0;

                    const betTypePermission = getPresetPermission(
                      bet.operation_type as OperationPreset,
                    );

                    return (
                      <div key={index} className="space-y-4 rounded-2xl border bg-card p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-semibold">Aposta #{index + 1}</div>

                            <Badge variant="outline">{getOperationTypeLabel(bet.operation_type)}</Badge>

                            <Badge variant="outline">
                              {bet.launch_mode === 'multi' ? 'Multi Launch' : 'Conta única'}
                            </Badge>

                            {bet.is_exchange ? (
                              <Badge variant="outline">
                                Bolsa {bet.exchange_side === 'lay' ? 'Lay' : 'Back'}
                              </Badge>
                            ) : null}

                            {freebetMode ? <Badge variant="outline">Freebet</Badge> : null}

                            {isBoosted ? (
                              <Badge variant="outline">Boost {Number(boost || 0)}%</Badge>
                            ) : null}

                            {bet.launch_mode === 'single' && bet.bookmaker_account_id ? (
                              <Badge variant="outline">
                                {getAccountDisplayLabel(bet.bookmaker_account_id, bet.bookmaker_id)}
                              </Badge>
                            ) : null}

                            {bet.launch_mode === 'multi' && multiSelectedCount > 0 ? (
                              <Badge variant="outline">
                                {multiSelectedCount} conta{multiSelectedCount > 1 ? 's' : ''}
                              </Badge>
                            ) : null}

                            {!betTypePermission.enabled && betTypePermission.badge ? (
                              <Badge variant="outline">{betTypePermission.badge}</Badge>
                            ) : null}
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeBetRow(index)}
                            disabled={bets.length === 1}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <Field label="Casa">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.bookmaker_id}
                              onChange={(e) => updateBet(index, 'bookmaker_id', e.target.value)}
                            >
                              <option value="">Selecione</option>
                              {bookmakers.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field label="Modo de lançamento">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.launch_mode}
                              onChange={(e) =>
                                updateBet(index, 'launch_mode', e.target.value as LaunchMode)
                              }
                              disabled={!bet.bookmaker_id}
                            >
                              <option value="single">Conta única</option>
                              <option value="multi" disabled={!multiLaunchPermission.enabled}>
                                Multi Launch {!multiLaunchPermission.enabled ? '(Pro)' : ''}
                              </option>
                            </select>
                          </Field>

                          {bet.launch_mode === 'single' ? (
                            <>
                              <Field label="Conta da casa">
                                <select
                                  className="h-10 w-full rounded-md border bg-background px-3"
                                  value={bet.bookmaker_account_id}
                                  onChange={(e) =>
                                    updateBet(index, 'bookmaker_account_id', e.target.value)
                                  }
                                  disabled={!bet.bookmaker_id}
                                >
                                  <option value="">
                                    {bet.bookmaker_id
                                      ? accountsForThisBookmaker.length > 0
                                        ? 'Selecione a conta'
                                        : 'Nenhuma conta cadastrada'
                                      : 'Selecione a casa primeiro'}
                                  </option>

                                  {accountsForThisBookmaker.map((account) => (
                                    <option key={account.id} value={account.id}>
                                      {account.account_name}
                                    </option>
                                  ))}
                                </select>
                              </Field>

                              <Field label={freebetMode ? 'Valor da freebet' : 'Stake'}>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={bet.stake}
                                  onChange={(e) => updateBet(index, 'stake', e.target.value)}
                                />
                              </Field>
                            </>
                          ) : (
                            <div className="space-y-4 rounded-xl border border-dashed p-4 md:col-span-2">
                              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                                <div>
                                  <div className="text-sm font-medium">Multi Launch por conta</div>
                                  <p className="text-xs text-muted-foreground">
                                    Ideal para odds aumentadas em várias contas da mesma casa.
                                  </p>
                                </div>

                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="Stake rápida para todas"
                                    onChange={(e) => applySingleStakeToAll(index, e.target.value)}
                                  />
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => addAccountEntry(index)}
                                    disabled={
                                      !multiLaunchPermission.enabled ||
                                      (Number.isFinite(saas.limits.maxBetsPerOperation) &&
                                        remainingBetSlots <= 0)
                                    }
                                  >
                                    <Plus className="mr-2 h-4 w-4" />
                                    Adicionar conta
                                  </Button>
                                </div>
                              </div>

                              {!multiLaunchPermission.enabled && (
                                <InlineNotice
                                  tone="warning"
                                  title="Multi Launch bloqueado"
                                  description={multiLaunchPermission.reason || 'Faça upgrade para PRO.'}
                                />
                              )}

                              <div className="space-y-3">
                                {bet.account_entries.map((entry, entryIndex) => (
                                  <div
                                    key={entry.id}
                                    className="grid grid-cols-1 gap-3 rounded-lg border p-3 md:grid-cols-[1fr_180px_48px]"
                                  >
                                    <div>
                                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                                        Conta #{entryIndex + 1}
                                      </div>
                                      <select
                                        className="h-10 w-full rounded-md border bg-background px-3"
                                        value={entry.bookmaker_account_id}
                                        onChange={(e) =>
                                          updateAccountEntry(
                                            index,
                                            entry.id,
                                            'bookmaker_account_id',
                                            e.target.value,
                                          )
                                        }
                                        disabled={!bet.bookmaker_id}
                                      >
                                        <option value="">
                                          {bet.bookmaker_id
                                            ? accountsForThisBookmaker.length > 0
                                              ? 'Selecione a conta'
                                              : 'Nenhuma conta cadastrada'
                                            : 'Selecione a casa primeiro'}
                                        </option>

                                        {accountsForThisBookmaker.map((account) => (
                                          <option key={account.id} value={account.id}>
                                            {account.account_name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div>
                                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                                        {freebetMode ? 'Freebet' : 'Stake'}
                                      </div>
                                      <Input
                                        type="number"
                                        step="0.01"
                                        value={entry.stake}
                                        onChange={(e) =>
                                          updateAccountEntry(index, entry.id, 'stake', e.target.value)
                                        }
                                        placeholder="0,00"
                                      />
                                    </div>

                                    <div className="flex items-end">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => removeAccountEntry(index, entry.id)}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                <MiniStat label="Contas válidas" value={String(multiSelectedCount)} />
                                <MiniStat label="Stake total" value={brl(multiStakeTotal)} />
                                <MiniStat
                                  label="Média por conta"
                                  value={brl(
                                    multiSelectedCount > 0 ? multiStakeTotal / multiSelectedCount : 0,
                                  )}
                                />
                              </div>
                            </div>
                          )}

                          <Field label="Tipo da aposta">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.operation_type}
                              onChange={(e) =>
                                updateBet(index, 'operation_type', e.target.value as BetOperationType)
                              }
                            >
                              <option value="simple_bet">Simples</option>
                              {(
                                ['double_attempt', 'odds_boost', 'freebet_extraction', 'arbitrage'] as OperationPreset[]
                              ).map((type) => {
                                const permission = getPresetPermission(type);
                                const labels: Record<OperationPreset, string> = {
                                  simple_bet: 'Simples',
                                  double_attempt: 'Tentativa de Duplo',
                                  odds_boost: 'Odd aumentada',
                                  freebet_extraction: 'Extração de Freebet',
                                  arbitrage: 'Arbitragem',
                                };

                                return (
                                  <option key={type} value={type} disabled={!permission.enabled}>
                                    {labels[type]}
                                    {!permission.enabled
                                      ? permission.badge === 'Pro'
                                        ? ' (Pro)'
                                        : ' (bloqueado)'
                                      : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </Field>

                          <Field label="Modelo de mercado">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.market_template || 'custom'}
                              onChange={(e) => applyMarketToBet(index, e.target.value)}
                            >
                              <option value="custom">Personalizado</option>
                              {MARKET_PRESETS.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field label="Mercado">
                            {bet.market_template && bet.market_template !== 'custom' ? (
                              <Input value={bet.market} readOnly />
                            ) : (
                              <Input
                                value={bet.market}
                                onChange={(e) => updateBet(index, 'market', e.target.value)}
                                placeholder="Ex: Match Odds, Over 2.5, Ambas marcam"
                              />
                            )}
                          </Field>

                          <div className="md:col-span-2">
                            {autoOutcome ? (
                              <Field label="Cenário da aposta">
                                <select
                                  className="h-10 w-full rounded-md border bg-background px-3"
                                  value={bet.outcome_key}
                                  onChange={(e) => applyOutcomeSelection(index, e.target.value)}
                                >
                                  <option value="">Selecione o cenário</option>
                                  {outcomeOptions.map((item) => (
                                    <option key={item.key} value={item.key}>
                                      {item.label}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                            ) : (
                              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <Field label="Chave do cenário">
                                  <Input
                                    value={bet.outcome_key}
                                    onChange={(e) => updateBet(index, 'outcome_key', e.target.value)}
                                    placeholder="Ex: home, away, draw, over_2_5"
                                  />
                                </Field>

                                <Field label="Nome do cenário">
                                  <Input
                                    value={bet.outcome_label}
                                    onChange={(e) => updateBet(index, 'outcome_label', e.target.value)}
                                    placeholder="Ex: Mandante, Visitante, Empate, Over 2.5"
                                  />
                                </Field>
                              </div>
                            )}
                          </div>

                          {autoOutcome && (
                            <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700 md:col-span-2">
                              {operation.operation_kind === 'arbitrage' ||
                              operation.operation_kind === 'double_attempt'
                                ? 'As linhas foram montadas automaticamente com base no mercado escolhido.'
                                : 'Cenário automatizado pelo mercado selecionado. Isso ajuda o cálculo projetado a identificar corretamente cada resultado.'}
                            </div>
                          )}

                          <Field label="Odd original">
                            <Input
                              type="number"
                              step="0.01"
                              value={bet.odds}
                              onChange={(e) => updateBet(index, 'odds', e.target.value)}
                            />
                          </Field>

                          <Field label="Aumento %">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.boosted_percentage}
                              onChange={(e) => updateBet(index, 'boosted_percentage', e.target.value)}
                            >
                              <option value="0">Sem boost</option>
                              <option
                                value={String(settings?.default_boost_25 || 25)}
                                disabled={!canUseBoostValue(String(settings?.default_boost_25 || 25))}
                              >
                                25% {!canUseBoostValue(String(settings?.default_boost_25 || 25)) ? '(Pro)' : ''}
                              </option>
                              <option
                                value={String(settings?.default_boost_30 || 30)}
                                disabled={!canUseBoostValue(String(settings?.default_boost_30 || 30))}
                              >
                                30% {!canUseBoostValue(String(settings?.default_boost_30 || 30)) ? '(Pro)' : ''}
                              </option>
                              <option
                                value={String(settings?.default_boost_50 || 50)}
                                disabled={!canUseBoostValue(String(settings?.default_boost_50 || 50))}
                              >
                                50% {!canUseBoostValue(String(settings?.default_boost_50 || 50)) ? '(Pro)' : ''}
                              </option>
                            </select>
                          </Field>

                          <Field label="Resultado inicial">
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3"
                              value={bet.result}
                              onChange={(e) =>
                                updateBet(index, 'result', e.target.value as BetFormResult)
                              }
                            >
                              <option value="pending">Pendente</option>
                              <option value="green">Green</option>
                              <option value="red">Red</option>
                              <option value="cancelled">Cancelada</option>
                            </select>
                          </Field>

                          <label className="flex items-center gap-3 rounded-lg border p-3 md:col-span-2">
                            <input
                              type="checkbox"
                              checked={bet.is_exchange}
                              onChange={(e) => updateBet(index, 'is_exchange', e.target.checked)}
                            />
                            <span>Essa ponta foi na bolsa e deve aplicar comissão de {commission}%.</span>
                          </label>

                          {bet.is_exchange && (
                            <>
                              <Field label="Lado da bolsa">
                                <select
                                  className="h-10 w-full rounded-md border bg-background px-3"
                                  value={bet.exchange_side}
                                  onChange={(e) =>
                                    updateBet(index, 'exchange_side', e.target.value as BetExchangeSide)
                                  }
                                >
                                  <option value="back">Back</option>
                                  <option value="lay">Lay</option>
                                </select>
                              </Field>

                              <Field
                                label={
                                  bet.launch_mode === 'multi'
                                    ? 'Responsabilidade total'
                                    : 'Responsabilidade'
                                }
                              >
                                <Input value={isLay ? brl(previewLiability) : brl(0)} readOnly />
                              </Field>
                            </>
                          )}

                          <div className="md:col-span-2">
                            <Field label="Observações da aposta">
                              <Textarea
                                value={bet.notes}
                                onChange={(e) => updateBet(index, 'notes', e.target.value)}
                                rows={2}
                              />
                            </Field>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                          <MiniStat label="Tipo" value={getOperationTypeLabel(bet.operation_type)} />
                          <MiniStat
                            label={isLay ? 'Odd lay' : 'Odd final'}
                            value={(isLay ? odds : boostedOdds).toFixed(2)}
                          />
                          <MiniStat
                            label={
                              freebetMode
                                ? 'Exposição real'
                                : isLay
                                  ? 'Responsabilidade'
                                  : 'Stake real'
                            }
                            value={brl(freebetMode ? 0 : isLay ? previewLiability : previewStake)}
                          />
                          <MiniStat
                            label={isLay ? 'Lucro da lay' : 'Lucro isolado'}
                            value={brl(projectedProfit)}
                            highlight
                          />
                        </div>

                        {bet.launch_mode === 'multi' && (
                          <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-3 text-sm text-violet-700">
                            Esse lançamento está em <strong>Multi Launch</strong>. Ao salvar, o sistema
                            vai criar uma aposta para cada conta preenchida, mantendo a mesma odd,
                            mercado e cenário, com stake individual.
                          </div>
                        )}

                        {freebetMode && (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700">
                            Essa aposta usa saldo bônus. O saldo real da casa não será descontado ao
                            lançar nem ao perder.
                          </div>
                        )}

                        {bet.is_exchange && (
                          <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700">
                            {bet.exchange_side === 'lay' ? (
                              <>
                                Essa ponta está na bolsa como <strong>LAY</strong>. Você ganha a
                                stake se o cenário não acontecer e arrisca a responsabilidade de{' '}
                                <strong>{brl(previewLiability)}</strong>. Comissão aplicada: {commission}%
                                sobre o lucro.
                              </>
                            ) : (
                              <>
                                Essa ponta está na bolsa como <strong>BACK</strong>. Comissão aplicada:{' '}
                                {commission}% sobre o lucro projetado.
                              </>
                            )}
                          </div>
                        )}

                        {isBoosted && !isLay && (
                          <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-700">
                            Essa ponta usa odd aumentada. Odd original {Number(odds || 0).toFixed(2)}
                            {' → '}odd final {boostedOdds.toFixed(2)}.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {(!canCreateOperation || isOverBetLimit || !canCreateBetsThisMonth) && upgradeMessage && (
                <UpgradeBanner
                  title="Operação limitada pelo plano atual"
                  description={upgradeMessage}
                  compact
                  onUpgrade={goToUpgrade}
                />
              )}

                <div className="flex gap-3">
                  <Button
                    type="submit"
                    disabled={addOperation.isPending || updateOperation.isPending || !canSubmitOperation}
                    title={!canSubmitOperation ? submitBlockMessage || getBlockedMessage() : undefined}
                  >
                    {isEditMode ? 'Salvar alterações' : 'Salvar operação'}
                  </Button>

                  <Button type="button" variant="outline" onClick={() => setLocation('/operations')}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Resumo da operação</CardTitle>
            <CardDescription>Visão executiva antes de salvar.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 text-sm">
            <SummaryHighlight
              tone={healthTone}
              title={getProjectedLabel(projected.min_net, projected.max_net)}
              description={
                projected.min_net > 0
                  ? 'Todos os cenários válidos estão positivos.'
                  : projected.max_net <= 0
                    ? 'Todos os cenários válidos estão não positivos.'
                    : 'Há variação entre cenários positivos e negativos.'
              }
            />

            <div className="grid grid-cols-1 gap-3">
              <MiniStat label="Evento" value={operation.event_name || '—'} />
              <MiniStat label="Tipo principal" value={getOperationTypeLabel(operation.operation_kind)} />
            </div>

            <PreviewRow label="Templates de aposta" value={String(betTemplatesCount)} />
            <PreviewRow label="Apostas que serão criadas" value={String(totals.count)} />
            <PreviewRow
              label="Limite por operação"
              value={limitText(saas.limits.maxBetsPerOperation)}
              highlight={!isOverBetLimit}
            />
            <PreviewRow
              label="Bets restantes no mês"
              value={
                saas.usage.betsRemainingThisMonth === null
                  ? '—'
                  : String(saas.usage.betsRemainingThisMonth)
              }
              highlight={canCreateBetsThisMonth}
            />
            <PreviewRow label="Stake total" value={brl(totals.totalStake)} />
            <PreviewRow label="Exposição real simples" value={brl(totals.realExposure)} />
            <PreviewRow label="Exposição projetada" value={brl(projected.total_exposure)} />
            <PreviewRow
              label="Projeção mínima"
              value={brl(projected.min_net)}
              highlight={projected.min_net >= 0}
            />
            <PreviewRow
              label="Projeção máxima"
              value={brl(projected.max_net)}
              highlight={projected.max_net >= 0}
            />
            <PreviewRow label="ROI mínimo" value={pct(projected.min_roi_pct)} />
            <PreviewRow label="Pontos na bolsa" value={String(totals.exchangeCount)} />
            <PreviewRow label="Pontos freebet" value={String(totals.freebetCount)} />
            <PreviewRow label="Pontos com boost" value={String(totals.boostedCount)} />
            <PreviewRow label="Comissão bolsa" value={`${commission}%`} />

            {!canCreateOperation && (
              <InlineNotice
                tone="danger"
                title="Não é possível criar agora"
                description="O número máximo de operações do plano foi atingido."
              />
            )}

            {!canCreateBetsThisMonth && (
              <InlineNotice
                tone="warning"
                title="Sem saldo mensal de apostas"
                description="Reduza a operação atual ou faça upgrade para continuar lançando."
              />
            )}

            {upgradeMessage ? (
            <UpgradeBanner
              compact
              title="Plano Free ativo"
              description={upgradeMessage}
              onUpgrade={goToUpgrade}
            />
          ) : (
              <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-700">
                Plano PRO ativo. Recursos avançados liberados para operações mais completas.
              </div>
            )}

            {projected.scenarios.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="text-sm font-medium">Cenários projetados</div>

                <div className="space-y-2">
                  {projected.scenarios.map((scenario) => (
                    <div key={scenario.outcome_key} className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">{scenario.outcome_label}</div>
                      <div
                        className={classNames(
                          'mt-1 font-semibold',
                          scenario.net_result >= 0 ? 'text-green-600' : 'text-red-600',
                        )}
                      >
                        {brl(scenario.net_result)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tutorialPanelOpen && (
              <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-sm text-blue-700">
                <strong>Dica:</strong> antes de salvar, revise a projeção mínima e a quantidade real
                de apostas que serão criadas.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}


function PresetCard({
  title,
  description,
  icon,
  active,
  disabled,
  badge,
  onClick,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  active: boolean;
  disabled?: boolean;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={disabled}
      className={classNames(
        'rounded-2xl border p-4 text-left transition-all',
        active && 'border-primary bg-primary/5 ring-2 ring-primary/15',
        !active && !disabled && 'hover:border-primary/40 hover:bg-muted/40',
        disabled && 'cursor-not-allowed opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="rounded-lg border bg-background p-2">{icon}</div>
        {badge ? (
          <span className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
            {badge}
          </span>
        ) : null}
      </div>

      <div className="mt-4 font-semibold">{title}</div>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>

      {active && <div className="mt-3 text-xs font-medium text-primary">Selecionado</div>}
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <div>{label}</div>
      {children}
    </label>
  );
}

function PreviewRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className={classNames('text-right font-semibold', highlight && 'text-green-600')}>
        {value}
      </span>
    </div>
  );
}

function MiniStat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={classNames('mt-1 break-words font-semibold', highlight && 'text-green-600')}>
        {value}
      </div>
    </div>
  );
}

function HintCard({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function SummaryHighlight({
  tone,
  title,
  description,
}: {
  tone: 'success' | 'warning' | 'danger' | 'info';
  title: string;
  description: string;
}) {
  const toneMap = {
    success: 'border-green-500/30 bg-green-500/10 text-green-700',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
    danger: 'border-red-500/30 bg-red-500/10 text-red-700',
    info: 'border-blue-500/30 bg-blue-500/10 text-blue-700',
  } as const;

  const iconMap = {
    success: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />,
    warning: <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />,
    danger: <XCircle className="mt-0.5 h-4 w-4 shrink-0" />,
    info: <Info className="mt-0.5 h-4 w-4 shrink-0" />,
  } as const;

  return (
    <div className={classNames('rounded-xl border p-4', toneMap[tone])}>
      <div className="flex items-start gap-3">
        {iconMap[tone]}
        <div>
          <div className="font-semibold">{title}</div>
          <div className="mt-1 text-sm">{description}</div>
        </div>
      </div>
    </div>
  );
}

function InlineNotice({
  tone,
  title,
  description,
}: {
  tone: 'success' | 'warning' | 'danger' | 'info';
  title: string;
  description: string;
}) {
  const toneMap = {
    success: {
      wrapper: 'border-green-500/30 bg-green-500/10 text-green-700',
      icon: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />,
    },
    warning: {
      wrapper: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
      icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />,
    },
    danger: {
      wrapper: 'border-red-500/30 bg-red-500/10 text-red-700',
      icon: <XCircle className="mt-0.5 h-4 w-4 shrink-0" />,
    },
    info: {
      wrapper: 'border-blue-500/30 bg-blue-500/10 text-blue-700',
      icon: <Info className="mt-0.5 h-4 w-4 shrink-0" />,
    },
  } as const;

  const current = toneMap[tone];

  return (
    <div className={classNames('rounded-xl border p-4 text-sm', current.wrapper)}>
      <div className="flex items-start gap-3">
        {current.icon}
        <div>
          <div className="font-semibold">{title}</div>
          <div className="mt-1">{description}</div>
        </div>
      </div>
    </div>
  );
}