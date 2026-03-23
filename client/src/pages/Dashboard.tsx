import { calculateBookmakerRealBalance } from '@/lib/balance';
const betmanagerBg = '/betmanager.png';
import DashboardLayout from '@/components/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useBets, useBookmakers, useMovements } from '@/hooks/useBetData';
import type { Bet } from '@/lib/types';
import {
  CircleDollarSign,
  Percent,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v || 0);

const BET365_WEEKLY_GOAL = 1500;
const BET365_WEEKLY_FREEBET = 100;

function getTodayKey() {
  return new Date().toLocaleDateString('en-CA');
}

function getStartOfWeekMonday(date: Date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function getEndOfWeekSunday(date: Date) {
  const start = getStartOfWeekMonday(date);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function toDateKey(date: Date) {
  return date.toLocaleDateString('en-CA');
}

function normalizeBookmakerName(value?: string | null) {
  return (value || '').trim().toLowerCase();
}

function getBetFinalOdds(bet: Bet) {
  return Number(bet.boosted_odds ?? bet.odds ?? 0);
}

function isBet365WeeklyClubEligible(bet: Bet, startKey: string, endKey: string) {
  const bookmakerName = normalizeBookmakerName(bet.bookmaker_name);
  const betDate = bet.bet_date || '';
  const finalOdds = getBetFinalOdds(bet);
  const isExchange = Boolean(bet.is_exchange);
  const operationType = String(bet.operation_type || '');
  const isFreebetExtraction = operationType === 'freebet_extraction' || operationType === 'freebet';
  const isCancelled = bet.result === 'cancelled';

  return (
    bookmakerName.includes('bet365') &&
    betDate >= startKey &&
    betDate <= endKey &&
    finalOdds >= 2 &&
    bet.stake > 0 &&
    !isExchange &&
    !isFreebetExtraction &&
    !isCancelled
  );
}

function getBet365WeeklyClubProgress(bets: Bet[]) {
  const now = new Date();
  const start = getStartOfWeekMonday(now);
  const end = getEndOfWeekSunday(now);
  const startKey = toDateKey(start);
  const endKey = toDateKey(end);

  const qualifyingBets = bets.filter((bet) =>
    isBet365WeeklyClubEligible(bet, startKey, endKey),
  );

  const qualifiedStake = qualifyingBets.reduce((sum, bet) => sum + bet.stake, 0);
  const remaining = Math.max(0, BET365_WEEKLY_GOAL - qualifiedStake);
  const progressPct =
    BET365_WEEKLY_GOAL > 0 ? Math.min(100, (qualifiedStake / BET365_WEEKLY_GOAL) * 100) : 0;

  return {
    start,
    end,
    startKey,
    endKey,
    qualifiedStake,
    goal: BET365_WEEKLY_GOAL,
    remaining,
    progressPct,
    reached: qualifiedStake >= BET365_WEEKLY_GOAL,
    qualifyingBetsCount: qualifyingBets.length,
    freebetReward: BET365_WEEKLY_FREEBET,
  };
}

export default function Dashboard() {
  const { data: bets = [], isLoading: betsLoading } = useBets();
  const { data: bookmakers = [] } = useBookmakers();
  const { data: movements = [] } = useMovements();

  const todayKey = getTodayKey();
  const monthKey = todayKey.slice(0, 7);

  const settled = bets.filter((bet) => bet.result !== 'pending');
  const totalProfit = settled.reduce((sum, bet) => sum + bet.net_profit, 0);
  const totalStake = bets.reduce((sum, bet) => sum + bet.stake, 0);

  const todayProfit = settled
    .filter((bet) => bet.bet_date === todayKey)
    .reduce((sum, bet) => sum + bet.net_profit, 0);

  const monthProfit = settled
    .filter((bet) => bet.bet_date?.startsWith(monthKey))
    .reduce((sum, bet) => sum + bet.net_profit, 0);

  const roi = totalStake > 0 ? (totalProfit / totalStake) * 100 : 0;

  const bankroll = bookmakers.reduce((sum, bookmaker) => {
    return sum + calculateBookmakerRealBalance(bookmaker, bets, movements);
  }, 0);

  const recent = [...bets]
    .sort((a, b) => {
      const aKey = `${a.bet_date || ''}-${a.created_at || ''}`;
      const bKey = `${b.bet_date || ''}-${b.created_at || ''}`;
      return bKey.localeCompare(aKey);
    })
    .slice(0, 6);

  const chartData = Array.from({ length: 14 }).map((_, idx) => {
    const date = new Date();
    date.setDate(date.getDate() - (13 - idx));
    const key = date.toLocaleDateString('en-CA');

    const dayProfit = settled
      .filter((bet) => bet.bet_date === key)
      .reduce((sum, bet) => sum + bet.net_profit, 0);

    return {
      date: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      profit: Number(dayProfit.toFixed(2)),
    };
  });

  const movementNet = movements.reduce((sum, item) => {
    return sum + (item.type === 'withdraw' ? -item.amount : item.amount);
  }, 0);

  const bet365Club = getBet365WeeklyClubProgress(bets);

  return (
    <DashboardLayout>
      <div
        className="relative min-h-[calc(100vh-120px)] w-full overflow-hidden bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${betmanagerBg})` }}
      >
        <div className="absolute inset-0 bg-black/75 backdrop-blur-[1px]" />

        <div className="relative z-10 space-y-6 p-4 md:p-6">
          <div>
            <h1 className="text-3xl font-bold text-white">Dashboard</h1>
            <p className="mt-1 text-white/75">
              Visão geral do seu desempenho e do seu caixa.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              title="Lucro total"
              value={brl(totalProfit)}
              icon={CircleDollarSign}
              tone={totalProfit >= 0 ? 'positive' : 'negative'}
              sub={`${settled.length} apostas encerradas`}
            />

            <MetricCard
              title="Lucro hoje"
              value={brl(todayProfit)}
              icon={todayProfit >= 0 ? TrendingUp : TrendingDown}
              tone={todayProfit >= 0 ? 'positive' : 'negative'}
              sub="Apenas hoje"
            />

            <MetricCard
              title="Lucro do mês"
              value={brl(monthProfit)}
              icon={monthProfit >= 0 ? TrendingUp : TrendingDown}
              tone={monthProfit >= 0 ? 'positive' : 'negative'}
              sub="Mês atual"
            />

            <MetricCard
              title="ROI"
              value={`${roi.toFixed(2)}%`}
              icon={Percent}
              tone={roi >= 0 ? 'positive' : 'negative'}
              sub="Sobre valor apostado"
            />

            <MetricCard
              title="Saldo nas casas"
              value={brl(bankroll)}
              icon={Wallet}
              tone={bankroll >= 0 ? 'positive' : 'negative'}
              sub={`${bookmakers.length} casas cadastradas`}
            />
          </div>

          <Card
            className={`text-white shadow-xl backdrop-blur-md ${
              bet365Club.reached
                ? 'border-green-400/30 bg-green-500/10'
                : 'border-blue-400/30 bg-blue-500/10'
            }`}
          >
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <Target
                      className={`h-4 w-4 ${
                        bet365Club.reached ? 'text-green-300' : 'text-blue-300'
                      }`}
                    />
                    Clube semanal bet365
                  </CardTitle>
                  <CardDescription className="text-white/70">
                    Soma das apostas válidas da semana com odd final mínima de 2.00.
                  </CardDescription>
                </div>

                <div
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    bet365Club.reached
                      ? 'border-green-300/40 bg-green-400/20 text-green-200'
                      : 'border-blue-300/40 bg-blue-400/20 text-blue-200'
                  }`}
                >
                  {bet365Club.reached ? 'Meta atingida' : 'Em andamento'}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                <MiniStat
                  label="Período"
                  value={`${bet365Club.start.toLocaleDateString('pt-BR')} até ${bet365Club.end.toLocaleDateString('pt-BR')}`}
                />
                <MiniStat
                  label="Acumulado válido"
                  value={brl(bet365Club.qualifiedStake)}
                  valueClassName={bet365Club.reached ? 'text-green-300' : ''}
                />
                <MiniStat label="Meta" value={brl(bet365Club.goal)} />
                <MiniStat
                  label="Faltam"
                  value={brl(bet365Club.remaining)}
                  valueClassName={bet365Club.remaining === 0 ? 'text-green-300' : ''}
                />
                <MiniStat
                  label="Freebet esperada"
                  value={brl(bet365Club.freebetReward)}
                  valueClassName="text-green-300"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-white/70">Progresso semanal</span>
                  <span className="font-semibold text-white">
                    {bet365Club.progressPct.toFixed(1)}%
                  </span>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all ${
                      bet365Club.reached ? 'bg-green-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${bet365Club.progressPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 text-xs text-white/65">
                  <span>{bet365Club.qualifyingBetsCount} aposta(s) válida(s) na semana</span>
                  <span>Odd mínima: 2.00</span>
                </div>
              </div>

              <div
                className={`rounded-lg border p-3 text-sm ${
                  bet365Club.reached
                    ? 'border-green-400/30 bg-green-500/10 text-green-200'
                    : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                }`}
              >
                {bet365Club.reached
                  ? `Meta semanal batida. Você já atingiu os ${brl(
                      bet365Club.goal,
                    )} em apostas válidas e está elegível para a freebet de ${brl(
                      bet365Club.freebetReward,
                    )}.`
                  : `Você acumulou ${brl(
                      bet365Club.qualifiedStake,
                    )} até agora. Ainda faltam ${brl(
                      bet365Club.remaining,
                    )} em apostas válidas da bet365 para bater a meta semanal.`}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2 border-white/10 bg-white/10 text-white shadow-xl backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-white">Evolução dos últimos 14 dias</CardTitle>
                <CardDescription className="text-white/70">
                  Lucro líquido por dia.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.65)" />
                    <YAxis stroke="rgba(255,255,255,0.65)" />
                    <Tooltip
                      formatter={(value: number) => brl(value)}
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: 12,
                        color: '#fff',
                      }}
                      labelStyle={{ color: '#fff' }}
                    />
                    <Bar dataKey="profit" radius={[6, 6, 0, 0]} fill="rgba(34,197,94,0.9)" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-white/10 bg-white/10 text-white shadow-xl backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-white">Resumo rápido</CardTitle>
                <CardDescription className="text-white/70">
                  Indicadores do momento.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <SummaryRow label="Total apostado" value={brl(totalStake)} />
                <SummaryRow label="Movimentação líquida" value={brl(movementNet)} />
                <SummaryRow
                  label="Apostas pendentes"
                  value={String(bets.filter((bet) => bet.result === 'pending').length)}
                />
                <SummaryRow
                  label="Greens"
                  value={String(bets.filter((bet) => bet.result === 'green').length)}
                />
                <SummaryRow
                  label="Reds"
                  value={String(bets.filter((bet) => bet.result === 'red').length)}
                />
              </CardContent>
            </Card>
          </div>

          <Card className="border-white/10 bg-white/10 text-white shadow-xl backdrop-blur-md">
            <CardHeader>
              <CardTitle className="text-white">Apostas recentes</CardTitle>
              <CardDescription className="text-white/70">
                Últimos lançamentos feitos no sistema.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {betsLoading ? (
                <div className="py-8 text-center text-white/70">Carregando...</div>
              ) : recent.length === 0 ? (
                <div className="py-8 text-center text-white/70">
                  Ainda não há apostas cadastradas.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-white/60">
                        <th className="px-2 py-3 text-left">Data</th>
                        <th className="px-2 py-3 text-left">Evento</th>
                        <th className="px-2 py-3 text-left">Casa</th>
                        <th className="px-2 py-3 text-right">Stake</th>
                        <th className="px-2 py-3 text-center">Status</th>
                        <th className="px-2 py-3 text-right">Lucro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((bet) => (
                        <RecentBetRow key={bet.id} bet={bet} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}

function MetricCard({
  title,
  value,
  sub,
  tone = 'neutral',
  icon: Icon,
}: {
  title: string;
  value: string;
  sub: string;
  tone?: 'positive' | 'negative' | 'neutral';
  icon: any;
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-green-400'
      : tone === 'negative'
        ? 'text-red-400'
        : 'text-white';

  return (
    <Card className="border-white/10 bg-white/10 text-white shadow-xl backdrop-blur-md">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-sm font-medium text-white/70">{title}</CardTitle>
          <Icon className={`h-4 w-4 ${toneClass}`} />
        </div>
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold ${toneClass}`}>{value}</div>
        <div className="mt-1 text-xs text-white/60">{sub}</div>
      </CardContent>
    </Card>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/10 pb-3 last:border-b-0 last:pb-0">
      <span className="text-white/65">{label}</span>
      <span className="font-semibold text-white">{value}</span>
    </div>
  );
}

function MiniStat({
  label,
  value,
  valueClassName = '',
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/10 p-3 backdrop-blur-sm">
      <div className="text-xs text-white/60">{label}</div>
      <div className={`mt-1 break-words font-semibold text-white ${valueClassName}`}>{value}</div>
    </div>
  );
}

function RecentBetRow({ bet }: { bet: Bet }) {
  return (
    <tr className="border-b border-white/10 last:border-b-0 hover:bg-white/5">
      <td className="px-2 py-3">{new Date(bet.bet_date).toLocaleDateString('pt-BR')}</td>
      <td className="px-2 py-3">{bet.event_name}</td>
      <td className="px-2 py-3">{bet.bookmaker_name || '—'}</td>
      <td className="px-2 py-3 text-right">{brl(bet.stake)}</td>
      <td className="px-2 py-3 text-center">{bet.result}</td>
      <td
        className={`px-2 py-3 text-right font-semibold ${
          bet.net_profit >= 0 ? 'text-green-400' : 'text-red-400'
        }`}
      >
        {brl(bet.net_profit)}
      </td>
    </tr>
  );
}