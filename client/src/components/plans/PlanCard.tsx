import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Check, Crown, Sparkles } from 'lucide-react';

type PlanCardProps = {
  name: string;
  code: 'free' | 'pro';
  description: string;
  priceLabel: string;
  badge?: string;
  highlighted?: boolean;
  current?: boolean;
  ctaLabel: string;
  onCtaClick: () => void;
  disabled?: boolean;
  limits: {
    maxOperations: number | null;
    maxBetsPerMonth: number | null;
    maxBetsPerOperation: number | null;
    maxBookmakers: number | null;
    maxBookmakerAccounts: number | null;
  };
  features: string[];
};

function renderLimit(value: number | null) {
  return value === null ? 'Ilimitado' : String(value);
}

function getPriceSuffix(code: 'free' | 'pro', priceLabel: string) {
  const normalized = priceLabel.toLowerCase();

  if (code === 'pro') {
    return normalized.includes('/mês') || normalized.includes('por mês') ? null : '/ mês';
  }

  return normalized.includes('grátis') || normalized.includes('r$ 0') ? 'para começar' : null;
}

export default function PlanCard({
  name,
  code,
  description,
  priceLabel,
  badge,
  highlighted = false,
  current = false,
  ctaLabel,
  onCtaClick,
  disabled = false,
  limits,
  features,
}: PlanCardProps) {
  const priceSuffix = getPriceSuffix(code, priceLabel);

  return (
    <Card
      className={cn(
        'relative flex h-full flex-col overflow-hidden border bg-card/85 backdrop-blur-sm transition-all duration-200',
        highlighted
          ? 'border-primary/50 shadow-2xl shadow-primary/10 ring-1 ring-primary/25'
          : 'border-border/70 shadow-sm',
        current && 'border-emerald-500/50 ring-1 ring-emerald-500/25',
      )}
    >
      {highlighted && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/12 to-transparent" />
      )}

      <CardHeader className="relative space-y-5 pb-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <CardTitle className="text-2xl font-semibold tracking-tight">{name}</CardTitle>

              {code === 'pro' ? (
                <Crown className="h-5 w-5 text-primary" />
              ) : (
                <Sparkles className="h-5 w-5 text-muted-foreground" />
              )}
            </div>

            <p className="max-w-sm text-sm leading-6 text-muted-foreground">{description}</p>
          </div>

          <div className="flex flex-row flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            {badge ? (
              <Badge
                variant="secondary"
                className={cn(
                  'border',
                  highlighted
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-foreground',
                )}
              >
                {badge}
              </Badge>
            ) : null}

            {current ? (
              <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/10">
                Plano atual
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="text-4xl font-bold tracking-tight">{priceLabel}</div>
          {priceSuffix ? <span className="pb-1 text-sm text-muted-foreground">{priceSuffix}</span> : null}
        </div>
      </CardHeader>

      <CardContent className="relative flex-1 space-y-8">
        <section className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Limites do plano
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
              <div className="text-xs text-muted-foreground">Operações</div>
              <div className="mt-1 text-lg font-semibold">{renderLimit(limits.maxOperations)}</div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
              <div className="text-xs text-muted-foreground">Apostas por mês</div>
              <div className="mt-1 text-lg font-semibold">
                {renderLimit(limits.maxBetsPerMonth)}
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
              <div className="text-xs text-muted-foreground">Apostas por operação</div>
              <div className="mt-1 text-lg font-semibold">
                {renderLimit(limits.maxBetsPerOperation)}
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-4">
              <div className="text-xs text-muted-foreground">Casas</div>
              <div className="mt-1 text-lg font-semibold">{renderLimit(limits.maxBookmakers)}</div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/70 p-4 sm:col-span-2">
              <div className="text-xs text-muted-foreground">Contas de casas</div>
              <div className="mt-1 text-lg font-semibold">
                {renderLimit(limits.maxBookmakerAccounts)}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Recursos incluídos
          </div>

          <div className="space-y-3">
            {features.map((feature) => (
              <div key={feature} className="flex items-start gap-3">
                <div className="mt-0.5 rounded-full border border-primary/20 bg-primary/10 p-1">
                  <Check className="h-3.5 w-3.5 text-primary" />
                </div>
                <div className="text-sm leading-6 text-foreground/90">{feature}</div>
              </div>
            ))}
          </div>
        </section>
      </CardContent>

      <CardFooter className="relative mt-auto pt-6">
        <Button
          onClick={onCtaClick}
          disabled={disabled}
          className={cn(
            'h-11 w-full rounded-xl text-sm font-semibold',
            current && 'bg-emerald-600 text-white hover:bg-emerald-600',
          )}
          variant={current ? 'default' : highlighted ? 'default' : 'outline'}
        >
          {ctaLabel}
        </Button>
      </CardFooter>
    </Card>
  );
}