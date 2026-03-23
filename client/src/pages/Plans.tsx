import DashboardLayout from '@/components/DashboardLayout';
import PlanCard from '@/components/plans/PlanCard';
import PlanUpgradeModal from '@/components/plans/PlanUpgradeModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useCreateCheckout } from '@/hooks/useCreateCheckout';
import { useCreatePortalSession } from '@/hooks/useCreatePortalSession';
import { usePlan } from '@/hooks/usePlan';
import { useActivePlan } from '@/hooks/useBetData';
import { useCurrentUserPlan } from '@/hooks/useCurrentUserPlan';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CircleDollarSign,
  Crown,
  Gauge,
  Layers3,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';

type PlanCode = 'free' | 'pro';

type PlanPresentation = {
  code: PlanCode;
  name: string;
  description: string;
  priceLabel: string;
  badge?: string;
  highlighted?: boolean;
  limits: {
    maxOperations: number | null;
    maxBetsPerMonth: number | null;
    maxBetsPerOperation: number | null;
    maxBookmakers: number | null;
    maxBookmakerAccounts: number | null;
  };
  features: string[];
};

type ActivePlanLike = {
  plan_code?: string | null;
  plan_name?: string | null;
  subscription_status?: string | null;
  max_operations_per_month?: number | null;
  max_bets_per_month?: number | null;
  max_bookmakers?: number | null;
  max_bookmaker_accounts?: number | null;
  current_period_starts_at?: string | null;
  current_period_ends_at?: string | null;
  cancel_at_period_end?: boolean | null;
  cancelled_at?: string | null;
};

function pct(used: number, max: number | null) {
  if (max === null || max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

function remaining(used: number, max: number | null) {
  if (max === null) return null;
  return Math.max(0, max - used);
}

function formatLimit(value: number | null) {
  return value === null ? 'Ilimitado' : String(value);
}

function getPlanLabel(plan: PlanCode) {
  return plan === 'pro' ? 'Pro' : 'Free';
}

function getUsageTone(percent: number) {
  if (percent >= 100) return 'text-rose-600';
  if (percent >= 80) return 'text-amber-600';
  return 'text-emerald-600';
}

function buildCleanPath(path: string, searchParams: URLSearchParams) {
  const next = new URLSearchParams(searchParams);
  next.delete('checkout');

  const qs = next.toString();
  return qs ? `${path}?${qs}` : path;
}

function formatDatePtBr(value?: string | null) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString('pt-BR');
}

function getPlanStatusBadge(status?: string | null, isPro?: boolean) {
  if (!status) {
    return {
      label: isPro ? 'Pro ativo' : 'Free ativo',
      className: isPro
        ? 'border-primary/30 bg-primary/10 text-primary'
        : 'border-border bg-muted text-foreground',
    };
  }

  switch (status) {
    case 'trial':
      return {
        label: 'Período de teste',
        className: 'border-sky-500/20 bg-sky-500/10 text-sky-700',
      };
    case 'active':
      return {
        label: isPro ? 'Pro ativo' : 'Free ativo',
        className: isPro
          ? 'border-primary/30 bg-primary/10 text-primary'
          : 'border-border bg-muted text-foreground',
      };
    case 'past_due':
      return {
        label: 'Pagamento pendente',
        className: 'border-amber-500/20 bg-amber-500/10 text-amber-700',
      };
    case 'cancelled':
      return {
        label: 'Cancelado',
        className: 'border-rose-500/20 bg-rose-500/10 text-rose-700',
      };
    case 'expired':
      return {
        label: 'Expirado',
        className: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-700',
      };
    default:
      return {
        label: isPro ? 'Pro ativo' : 'Free ativo',
        className: isPro
          ? 'border-primary/30 bg-primary/10 text-primary'
          : 'border-border bg-muted text-foreground',
      };
  }
}

export default function Plans() {
  const queryClient = useQueryClient();
  const [location, navigate] = useLocation();

  const { plan, refetch: refetchPlan } = usePlan();
  const { data: rawActivePlan, refetch: refetchActivePlan } = useActivePlan();
  const { refetch: refetchCurrentUserPlan } = useCurrentUserPlan();
  const activePlan = (rawActivePlan ?? null) as ActivePlanLike | null;

  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [pollingPlan, setPollingPlan] = useState(false);

  const createCheckout = useCreateCheckout();
  const createPortalSession = useCreatePortalSession();

  const searchParams = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, [location]);

  const checkoutStatus = searchParams.get('checkout');

  // Invalida e força refetch de todas as queries relacionadas ao plano
  const invalidateAllPlanQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['active-plan'] }),
      queryClient.invalidateQueries({ queryKey: ['current-user-plan'] }),
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
      queryClient.invalidateQueries({ queryKey: ['operations'] }),
      queryClient.invalidateQueries({ queryKey: ['bets'] }),
      queryClient.invalidateQueries({ queryKey: ['bookmakers'] }),
      queryClient.invalidateQueries({ queryKey: ['bookmaker-accounts'] }),
    ]);
    await Promise.all([
      refetchActivePlan(),
      refetchCurrentUserPlan(),
      refetchPlan(),
    ]);
  }, [queryClient, refetchActivePlan, refetchCurrentUserPlan, refetchPlan]);

  // Polling após checkout=success para aguardar o webhook do Stripe processar
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingAttemptsRef = useRef(0);
  const MAX_POLLING_ATTEMPTS = 10;
  const POLLING_INTERVAL_MS = 3000;

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    pollingAttemptsRef.current = 0;
    setPollingPlan(false);
  }, []);

  const startPollingForProPlan = useCallback(() => {
    setPollingPlan(true);
    pollingAttemptsRef.current = 0;

    pollingRef.current = setInterval(async () => {
      pollingAttemptsRef.current += 1;

      await invalidateAllPlanQueries();

      // Verifica se o plano já foi atualizado para pro no cache
      const cachedPlan = queryClient.getQueryData<{ plan_code?: string } | null>([
        'current-user-plan',
      ]);
      const isPlanPro = cachedPlan?.plan_code === 'pro';

      if (isPlanPro || pollingAttemptsRef.current >= MAX_POLLING_ATTEMPTS) {
        stopPolling();

        if (isPlanPro) {
          toast.success('Plano Pro ativado com sucesso!', {
            description: 'Agora você tem acesso a todos os recursos premium.',
          });
        } else {
          toast.message('Plano sendo processado.', {
            description:
              'O webhook do Stripe pode levar alguns instantes. Recarregue a página se necessário.',
          });
        }
      }
    }, POLLING_INTERVAL_MS);
  }, [invalidateAllPlanQueries, queryClient, stopPolling]);

  // Limpa o intervalo ao desmontar
  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  useEffect(() => {
    if (!checkoutStatus) return;

    if (checkoutStatus === 'success') {
      toast.success('Pagamento concluído! Atualizando seu plano...', {
        description: 'Aguarde enquanto confirmamos o pagamento.',
      });

      // Invalida imediatamente e inicia polling
      void invalidateAllPlanQueries().then(() => {
        startPollingForProPlan();
      });
    }

    if (checkoutStatus === 'cancelled') {
      toast.message('Checkout cancelado.', {
        description: 'Nenhuma alteração foi feita no seu plano.',
      });
    }

    const cleanPath = buildCleanPath(window.location.pathname, searchParams);
    navigate(cleanPath, { replace: true });
  }, [checkoutStatus, navigate, searchParams, invalidateAllPlanQueries, startPollingForProPlan]);

  const currentPlan: PlanCode = plan.plan === 'pro' ? 'pro' : 'free';
  const subscriptionStatus = activePlan?.subscription_status ?? null;

  const isPro = currentPlan === 'pro';
  const isTrial = subscriptionStatus === 'trial';
  const isPastDue = subscriptionStatus === 'past_due';
  const isCancelled = subscriptionStatus === 'cancelled';
  const isExpired = subscriptionStatus === 'expired';
  const cancelAtPeriodEnd = Boolean(activePlan?.cancel_at_period_end);

  const cycleEndDate = formatDatePtBr(activePlan?.current_period_ends_at);
  const cancelledAtDate = formatDatePtBr(activePlan?.cancelled_at);

  const hasPortalAccess =
    isPro &&
    !isExpired &&
    !isCancelled &&
    (isTrial || subscriptionStatus === 'active' || isPastDue || cancelAtPeriodEnd);

  const shouldOfferUpgrade = !hasPortalAccess;

  const currentLimits = useMemo(
    () => ({
      maxOperations: plan.limits.maxOperations,
      maxBetsPerMonth: plan.limits.maxBetsPerMonth,
      maxBetsPerOperation: plan.limits.maxBetsPerOperation,
      maxBookmakers: plan.limits.maxBookmakers,
      maxBookmakerAccounts: plan.limits.maxBookmakerAccounts,
    }),
    [plan.limits],
  );

  const usageForCards = useMemo(
    () => [
      {
        key: 'operations',
        label: 'Operações no mês',
        used: plan.usage.operationsUsed,
        max: currentLimits.maxOperations,
        description: 'Quantidade usada dentro do ciclo mensal atual.',
      },
      {
        key: 'bets',
        label: 'Apostas no mês',
        used: plan.usage.betsUsed,
        max: currentLimits.maxBetsPerMonth,
        description: 'Volume disponível dentro do limite mensal do plano.',
      },
      {
        key: 'bookmakers',
        label: 'Casas',
        used: plan.usage.bookmakersUsed,
        max: currentLimits.maxBookmakers,
        description: 'Número de casas que você pode cadastrar.',
      },
      {
        key: 'bookmakerAccounts',
        label: 'Contas das casas',
        used: plan.usage.bookmakerAccountsUsed,
        max: currentLimits.maxBookmakerAccounts,
        description: 'Quantidade de contas vinculadas às casas cadastradas.',
      },
    ],
    [currentLimits, plan],
  );

  const plans: PlanPresentation[] = useMemo(
    () => [
      {
        code: 'free',
        name: 'Free',
        description:
          'Para quem está começando a organizar operações e validar o fluxo dentro do Bet Manager.',
        priceLabel: 'R$ 0',
        limits: {
          maxOperations: 3,
          maxBetsPerMonth: 30,
          maxBetsPerOperation: 2,
          maxBookmakers: 3,
          maxBookmakerAccounts: 5,
        },
        features: [
          'Cadastro de casas, contas, apostas e operações',
          'Controle base de exposição e lucro real',
          'Agrupamento de múltiplas apostas por operação',
          'Leitura do plano atual e bloqueio por limite',
          'Estrutura ideal para validar o produto sem custo',
        ],
      },
      {
        code: 'pro',
        name: 'Pro',
        description:
          'Para usuários sérios que querem escalar o controle operacional com mais liberdade e percepção premium.',
        priceLabel: 'R$ 29/mês',
        badge: 'Recomendado',
        highlighted: true,
        limits: {
          maxOperations: null,
          maxBetsPerMonth: null,
          maxBetsPerOperation: null,
          maxBookmakers: null,
          maxBookmakerAccounts: null,
        },
        features: [
          'Operações, apostas, casas e contas sem limite',
          'Mais liberdade para estratégias com múltiplas entradas',
          'Base ideal para relatórios e recursos avançados',
          'Experiência premium com billing real via Stripe',
          'Prioridade para recursos futuros de performance e análise',
        ],
      },
    ],
    [],
  );

  const freePlan = plans.find((item) => item.code === 'free')!;
  const proPlan = plans.find((item) => item.code === 'pro')!;

  async function handleUpgradeClick() {
    if (hasPortalAccess) {
      await handleManageCurrentPlan();
      return;
    }

    setUpgradeModalOpen(true);
  }

  async function handleConfirmUpgrade() {
    try {
      const result = await createCheckout.mutateAsync({
        planCode: 'pro',
      });

      setUpgradeModalOpen(false);

      if (result?.url) {
        window.location.href = result.url;
        return;
      }

      throw new Error('A função não retornou a URL do checkout.');
    } catch (error: any) {
      toast.error('Não foi possível iniciar o upgrade.', {
        description: error?.message || 'Tente novamente.',
      });
    }
  }

  async function handleManageCurrentPlan() {
    if (!hasPortalAccess) {
      toast.message('Nenhuma assinatura ativa para gerenciar.', {
        description: 'Assine o plano Pro para abrir o portal da cobrança.',
      });
      return;
    }

    try {
      const result = await createPortalSession.mutateAsync();

      if (result?.url) {
        window.location.href = result.url;
        return;
      }

      throw new Error('A função não retornou a URL do portal.');
    } catch (error: any) {
      toast.error('Não foi possível abrir o portal da assinatura.', {
        description: error?.message || 'Tente novamente.',
      });
    }
  }

  function handleOpenComparison() {
    setUpgradeModalOpen(true);
  }

  const topUsagePercent = usageForCards.length
    ? Math.max(...usageForCards.map((item) => pct(item.used, item.max)))
    : 0;

  const statusBadge = pollingPlan
    ? { label: 'Aguardando confirmação...', className: 'border-sky-500/20 bg-sky-500/10 text-sky-700' }
    : getPlanStatusBadge(subscriptionStatus, isPro);
  const isBusy = createCheckout.isPending || createPortalSession.isPending || pollingPlan;

  const heroCtaLabel = hasPortalAccess ? 'Gerenciar plano atual' : 'Fazer upgrade para Pro';
  const footerCtaLabel = hasPortalAccess ? 'Gerenciar plano' : 'Quero fazer upgrade';

  return (
    <DashboardLayout>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
        <section className="relative overflow-hidden rounded-[28px] border border-border/60 bg-gradient-to-br from-background via-background to-muted/40 p-6 shadow-sm md:p-8 xl:p-10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(99,102,241,0.10),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.08),transparent_25%)]" />

          <div className="relative grid gap-8 xl:grid-cols-[1.2fr_0.8fr] xl:items-center">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <Badge className="border-primary/20 bg-primary/10 text-primary hover:bg-primary/10">
                  Bet Manager Plans
                </Badge>

                <Badge
                  variant="secondary"
                  className="border-border bg-background/80 text-foreground"
                >
                  Plano atual: {getPlanLabel(currentPlan)}
                </Badge>

                {subscriptionStatus && (
                  <Badge variant="outline" className="bg-background/80">
                    Status: {subscriptionStatus}
                  </Badge>
                )}
              </div>

              <div className="space-y-4">
                <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">
                  Upgrade de plano com visual premium, clareza de limites e base pronta para billing
                  real.
                </h1>

                <p className="max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
                  Estruture a experiência do Bet Manager como um SaaS financeiro de verdade:
                  comparação clara entre planos, percepção de valor, destaque do plano atual e CTA
                  pronto para integração com Stripe.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  size="lg"
                  className="h-11 rounded-xl px-6"
                  onClick={hasPortalAccess ? handleManageCurrentPlan : handleUpgradeClick}
                  disabled={isBusy}
                >
                  {heroCtaLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>

                <Button
                  size="lg"
                  variant="outline"
                  className="h-11 rounded-xl px-6"
                  onClick={handleOpenComparison}
                >
                  Ver comparação completa
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ShieldCheck className="h-4 w-4" />
                    Regras financeiras
                  </div>
                  <div className="mt-2 text-sm font-medium">
                    Lucro real, exposição e liability respeitados
                  </div>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Layers3 className="h-4 w-4" />
                    Multi-operação
                  </div>
                  <div className="mt-2 text-sm font-medium">
                    Estrutura pensada para operações com múltiplas apostas
                  </div>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Gauge className="h-4 w-4" />
                    Controle de limites
                  </div>
                  <div className="mt-2 text-sm font-medium">
                    Experiência orientada ao plano atual do usuário
                  </div>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Rocket className="h-4 w-4" />
                    Billing-ready
                  </div>
                  <div className="mt-2 text-sm font-medium">
                    Checkout real, webhook e atualização automática do plano
                  </div>
                </div>
              </div>
            </div>

            <Card className="border-border/70 bg-background/85 shadow-xl backdrop-blur">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">Resumo do seu plano</CardTitle>
                    <CardDescription>
                      Status atual, consumo e momento ideal para upgrade.
                    </CardDescription>
                  </div>

                  <div
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-semibold',
                      statusBadge.className,
                    )}
                  >
                    {statusBadge.label}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                <div className="rounded-2xl border border-border/70 bg-muted/40 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm text-muted-foreground">Plano atual</div>
                      <div className="mt-1 flex items-center gap-2 text-2xl font-semibold">
                        {activePlan?.plan_name || (isPro ? 'Pro' : 'Free')}
                        {isPro ? (
                          <Crown className="h-5 w-5 text-primary" />
                        ) : (
                          <Sparkles className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-sm text-muted-foreground">Maior uso</div>
                      <div
                        className={cn('mt-1 text-xl font-semibold', getUsageTone(topUsagePercent))}
                      >
                        {topUsagePercent}%
                      </div>
                    </div>
                  </div>

                  {activePlan?.current_period_ends_at && isPro && (
                    <div className="mt-4 text-sm text-muted-foreground">
                      Renovação/fim do ciclo:{' '}
                      <span className="font-medium text-foreground">{cycleEndDate}</span>
                    </div>
                  )}
                </div>

                {isPastDue && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Existe uma pendência de pagamento</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          Seu plano ainda está vinculado à Stripe, mas há cobrança pendente. Abra o
                          portal para atualizar o método de pagamento e regularizar a assinatura.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {cancelAtPeriodEnd && isPro && cycleEndDate && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Cancelamento agendado</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          Sua assinatura continuará funcionando até{' '}
                          <span className="font-medium text-foreground">{cycleEndDate}</span>. Até
                          lá, você ainda mantém acesso ao plano Pro.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {isCancelled && (
                  <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2">
                        <AlertTriangle className="h-4 w-4 text-rose-600" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Assinatura cancelada</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          {cancelledAtDate
                            ? `Seu cancelamento foi registrado em ${cancelledAtDate}.`
                            : 'Seu cancelamento já foi registrado.'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {isExpired && (
                  <div className="rounded-2xl border border-zinc-500/20 bg-zinc-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-zinc-500/20 bg-zinc-500/10 p-2">
                        <AlertTriangle className="h-4 w-4 text-zinc-700" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Plano expirado</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          Seu acesso premium expirou. Você pode assinar novamente o Pro para
                          retomar a experiência completa.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {usageForCards.map((item) => {
                    const percent = pct(item.used, item.max);
                    const left = remaining(item.used, item.max);

                    return (
                      <div key={item.key} className="space-y-2">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-sm font-medium">{item.label}</div>
                            <div className="text-xs leading-5 text-muted-foreground">
                              {item.description}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="text-sm font-semibold">
                              {item.used} / {formatLimit(item.max)}
                            </div>
                            <div className={cn('text-xs', getUsageTone(percent))}>
                              {left === null ? 'Sem limite' : `${left} restantes`}
                            </div>
                          </div>
                        </div>

                        <Progress value={item.max === null ? 0 : percent} className="h-2.5" />
                      </div>
                    );
                  })}
                </div>

                {shouldOfferUpgrade ? (
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Hora de destravar seu uso</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          O plano Pro remove os limites de operação, apostas, casas e contas,
                          deixando o Bet Manager pronto para uso intenso e evolução de recursos
                          premium.
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      </div>

                      <div className="space-y-1">
                        <div className="font-medium">Você já está no plano mais completo</div>
                        <div className="text-sm leading-6 text-muted-foreground">
                          A próxima evolução aqui pode incluir gestão de cobrança, histórico de
                          pagamento, invoices, renovação e downgrade controlado.
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="grid gap-6 lg:grid-cols-2">
            <PlanCard
              name={freePlan.name}
              code={freePlan.code}
              description={freePlan.description}
              priceLabel={freePlan.priceLabel}
              current={!hasPortalAccess}
              ctaLabel={!hasPortalAccess ? 'Seu plano atual' : 'Plano gratuito'}
              onCtaClick={() => {}}
              limits={freePlan.limits}
              features={freePlan.features}
            />

            <PlanCard
              name={proPlan.name}
              code={proPlan.code}
              description={proPlan.description}
              priceLabel={proPlan.priceLabel}
              badge={proPlan.badge}
              highlighted={proPlan.highlighted}
              current={hasPortalAccess}
              ctaLabel={hasPortalAccess ? 'Gerenciar plano atual' : 'Fazer upgrade para Pro'}
              onCtaClick={hasPortalAccess ? handleManageCurrentPlan : handleUpgradeClick}
              limits={proPlan.limits}
              features={proPlan.features}
            />
          </div>

          <div className="space-y-6">
            <Card className="border-border/70 bg-card/80 shadow-sm">
              <CardHeader>
                <CardTitle className="text-xl">Por que o Pro converte melhor</CardTitle>
                <CardDescription>
                  Argumentação visual e de produto no padrão SaaS premium.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-border/70 p-4">
                  <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                    <Lock className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">Remove fricção de crescimento</div>
                    <div className="mt-1 text-sm leading-6 text-muted-foreground">
                      Em vez de apenas “mais recursos”, o Pro comunica liberdade operacional e
                      continuidade de uso sem interrupções por limite.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-border/70 p-4">
                  <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">Base pronta para expansão premium</div>
                    <div className="mt-1 text-sm leading-6 text-muted-foreground">
                      Essa tela já sustenta futuras áreas como histórico de cobrança, comparativo
                      anual, retenção, trials e funis de upgrade.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-border/70 p-4">
                  <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                    <CircleDollarSign className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">Pronta para billing real</div>
                    <div className="mt-1 text-sm leading-6 text-muted-foreground">
                      Os CTAs já estão definidos para acoplar checkout, retorno do Stripe, portal
                      do cliente e sincronização automática do status do plano.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 via-background to-background shadow-sm">
              <CardHeader>
                <CardTitle className="text-xl">CTA final de upgrade</CardTitle>
                <CardDescription>
                  Área ideal para reforçar valor e capturar conversão.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <div className="text-lg font-semibold">
                    {hasPortalAccess
                      ? 'Seu plano Pro já está ativo'
                      : 'Destrave o potencial completo do Bet Manager'}
                  </div>

                  <div className="text-sm leading-6 text-muted-foreground">
                    {hasPortalAccess
                      ? 'Você já está na experiência premium. Agora pode gerenciar cobrança, cartão e assinatura pelo portal da Stripe.'
                      : 'Saia dos limites do plano Free e prepare seu fluxo para operações sem restrição, com uma experiência mais robusta e profissional.'}
                  </div>
                </div>

                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                    Valor percebido
                  </div>
                  <div className="mt-2 text-sm leading-6 text-foreground/90">
                    Plano Pro = mais liberdade operacional, mais retenção e mais percepção de
                    produto sério.
                  </div>
                </div>

                <Button
                  size="lg"
                  className="h-11 w-full rounded-xl text-sm font-semibold"
                  onClick={hasPortalAccess ? handleManageCurrentPlan : handleUpgradeClick}
                  disabled={isBusy}
                >
                  {footerCtaLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </div>
        </section>

        <PlanUpgradeModal
          open={upgradeModalOpen}
          onOpenChange={setUpgradeModalOpen}
          currentPlan={currentPlan}
          onConfirmUpgrade={handleConfirmUpgrade}
          isSubmitting={createCheckout.isPending}
        />
      </div>
    </DashboardLayout>
  );
}