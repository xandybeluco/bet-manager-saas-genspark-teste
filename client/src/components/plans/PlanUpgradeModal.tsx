import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  Clock3,
  Crown,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

type PlanUpgradeModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPlan: 'free' | 'pro';
  onConfirmUpgrade: () => void | Promise<void>;
  isSubmitting?: boolean;
};

const includedItems = [
  'Operações ilimitadas',
  'Apostas ilimitadas no período',
  'Casas e contas sem limite',
  'Base pronta para relatórios e recursos premium',
  'Checkout real com Stripe e sincronização automática do plano',
];

const integrations = ['Stripe', 'Webhook', 'Supabase'];

export default function PlanUpgradeModal({
  open,
  onOpenChange,
  currentPlan,
  onConfirmUpgrade,
  isSubmitting = false,
}: PlanUpgradeModalProps) {
  const alreadyPro = currentPlan === 'pro';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden border-border/70 p-0 sm:max-w-2xl">
        <div className="relative">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(99,102,241,0.10),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.08),transparent_28%)]" />

          <div className="relative">
            <DialogHeader className="space-y-4 border-b border-border/60 px-6 pb-6 pt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-primary/20 bg-primary/10 text-primary hover:bg-primary/10">
                  Upgrade de plano
                </Badge>

                <Badge variant="secondary" className="border-border bg-background text-foreground">
                  {alreadyPro ? 'Plano Pro ativo' : 'Plano Pro recomendado'}
                </Badge>
              </div>

              <div className="space-y-2">
                <DialogTitle className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                  <Crown className="h-5 w-5 text-primary" />
                  {alreadyPro ? 'Você já está no Pro' : 'Fazer upgrade para o plano Pro'}
                </DialogTitle>

                <DialogDescription className="max-w-2xl text-sm leading-6 text-muted-foreground">
                  {alreadyPro
                    ? 'Seu plano mais completo já está ativo. Agora essa área pode evoluir para gestão de assinatura, cobrança e acesso ao portal do cliente.'
                    : 'Esse upgrade redireciona para um checkout real da Stripe e sincroniza automaticamente o plano ativo após a confirmação do pagamento.'}
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="grid gap-0 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-6 px-6 py-6">
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                          <Sparkles className="h-4 w-4 text-primary" />
                        </div>
                        <div className="text-sm font-semibold">Plano Pro</div>
                      </div>

                      <div className="text-sm leading-6 text-muted-foreground">
                        Mais liberdade operacional, menos fricção de crescimento e uma base de SaaS
                        pronta para billing real.
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-3xl font-bold tracking-tight">R$ 29</div>
                      <div className="text-xs text-muted-foreground">por mês</div>
                    </div>
                  </div>
                </div>

                <section className="space-y-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    O que entra no upgrade
                  </div>

                  <div className="space-y-3">
                    {includedItems.map((item) => (
                      <div key={item} className="flex items-start gap-3">
                        <div className="mt-0.5 rounded-full border border-primary/20 bg-primary/10 p-1">
                          <Check className="h-3.5 w-3.5 text-primary" />
                        </div>
                        <div className="text-sm leading-6 text-foreground/90">{item}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <Separator />

                <section className="space-y-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    Estado do fluxo
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" />
                        Billing
                      </div>
                      <div className="mt-2 text-sm font-medium">Stripe integrado</div>
                    </div>

                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        UX
                      </div>
                      <div className="mt-2 text-sm font-medium">Pronta para produção</div>
                    </div>

                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock3 className="h-3.5 w-3.5" />
                        Sincronização
                      </div>
                      <div className="mt-2 text-sm font-medium">Checkout + webhook ativos</div>
                    </div>
                  </div>
                </section>
              </div>

              <div className="border-t border-border/60 bg-muted/20 px-6 py-6 lg:border-l lg:border-t-0">
                <div className="space-y-6">
                  <div className="rounded-2xl border border-border/70 bg-background/85 p-5">
                    <div className="flex items-center gap-2">
                      <CircleDollarSign className="h-4 w-4 text-primary" />
                      <div className="text-sm font-semibold">Checkout real com Stripe</div>
                    </div>

                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      O botão deste modal abre uma Checkout Session real, com metadata do usuário e
                      atualização automática da assinatura no Supabase via webhook.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {integrations.map((item) => (
                        <Badge
                          key={item}
                          variant="secondary"
                          className="border-border bg-muted text-foreground"
                        >
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border/70 bg-background/85 p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                      Comportamento esperado
                    </div>

                    <div className="mt-4 space-y-3">
                      <div className="rounded-xl border border-border/70 bg-background/60 p-3 text-sm leading-6 text-muted-foreground">
                        1. Usuário clica em upgrade
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background/60 p-3 text-sm leading-6 text-muted-foreground">
                        2. Sistema cria a Checkout Session no Stripe
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background/60 p-3 text-sm leading-6 text-muted-foreground">
                        3. Webhook atualiza a assinatura no Supabase
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Button
                      size="lg"
                      className={cn('h-11 w-full rounded-xl text-sm font-semibold')}
                      onClick={onConfirmUpgrade}
                      disabled={alreadyPro || isSubmitting}
                    >
                      {alreadyPro ? (
                        'Plano Pro já ativo'
                      ) : isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Preparando checkout...
                        </>
                      ) : (
                        <>
                          Continuar para upgrade
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </>
                      )}
                    </Button>

                    <Button
                      size="lg"
                      variant="outline"
                      className="h-11 w-full rounded-xl text-sm font-semibold"
                      onClick={() => onOpenChange(false)}
                      disabled={isSubmitting}
                    >
                      Fechar
                    </Button>
                  </div>

                  {!alreadyPro ? (
                    <p className="text-xs leading-5 text-muted-foreground">
                      Ao clicar, o usuário será redirecionado para o checkout hospedado da Stripe.
                    </p>
                  ) : (
                    <p className="text-xs leading-5 text-muted-foreground">
                      Depois você pode reaproveitar esse mesmo modal para gestão da assinatura ou
                      abrir diretamente o portal do cliente.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}