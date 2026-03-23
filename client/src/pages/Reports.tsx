import DashboardLayout from '@/components/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useBets, useBookmakerAccounts } from '@/hooks/useBetData';
import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v || 0);

function getAccountLabel(
  bet: {
    bookmaker_name?: string | null;
    bookmaker_account_id?: string | null;
  },
  bookmakerAccounts: { id: string; account_name: string }[],
) {
  if (!bet.bookmaker_account_id) return 'Sem conta';

  const account = bookmakerAccounts.find((item) => item.id === bet.bookmaker_account_id);

  if (!account) return 'Conta removida';

  return bet.bookmaker_name ? `${bet.bookmaker_name} #${account.account_name}` : account.account_name;
}

export default function Reports() {
  const { data: bets = [] } = useBets();
  const { data: bookmakerAccounts = [] } = useBookmakerAccounts();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filtered = useMemo(
    () =>
      bets.filter((bet) => {
        if (startDate && bet.bet_date < startDate) return false;
        if (endDate && bet.bet_date > endDate) return false;
        return true;
      }),
    [bets, startDate, endDate],
  );

  const settled = useMemo(
    () => filtered.filter((bet) => bet.result !== 'pending' && bet.result !== 'cancelled'),
    [filtered],
  );

  const totalStake = filtered.reduce((sum, bet) => sum + bet.stake, 0);
  const totalProfit = filtered.reduce((sum, bet) => sum + bet.net_profit, 0);
  const totalBets = filtered.length;

  const winRate = settled.length
    ? (settled.filter((bet) => bet.result === 'green' || bet.result === 'cashout').length /
        settled.length) *
      100
    : 0;

  const roi = totalStake > 0 ? (totalProfit / totalStake) * 100 : 0;
  const avgProfitPerSettledBet = settled.length ? totalProfit / settled.length : 0;

  const byHouse = Object.values(
    filtered.reduce((acc, bet) => {
      const key = bet.bookmaker_name || 'Sem casa';

      acc[key] ||= { name: key, stake: 0, profit: 0, count: 0 };
      acc[key].stake += bet.stake;
      acc[key].profit += bet.net_profit;
      acc[key].count += 1;

      return acc;
    }, {} as Record<string, { name: string; stake: number; profit: number; count: number }>),
  ).sort((a, b) => b.stake - a.stake);

  const byAccount = Object.values(
    filtered.reduce((acc, bet) => {
      const key = bet.bookmaker_account_id || `sem-conta-${bet.bookmaker_name || 'geral'}`;
      const name = getAccountLabel(bet, bookmakerAccounts);

      acc[key] ||= { id: key, name, stake: 0, profit: 0, count: 0 };
      acc[key].stake += bet.stake;
      acc[key].profit += bet.net_profit;
      acc[key].count += 1;

      return acc;
    }, {} as Record<string, { id: string; name: string; stake: number; profit: number; count: number }>),
  ).sort((a, b) => b.stake - a.stake);

  const resultChart = [
    {
      name: 'Green',
      value: filtered.filter((bet) => bet.result === 'green').length,
      color: '#10b981',
    },
    {
      name: 'Red',
      value: filtered.filter((bet) => bet.result === 'red').length,
      color: '#ef4444',
    },
    {
      name: 'Pendente',
      value: filtered.filter((bet) => bet.result === 'pending').length,
      color: '#f59e0b',
    },
    {
      name: 'Cashout',
      value: filtered.filter((bet) => bet.result === 'cashout').length,
      color: '#3b82f6',
    },
    {
      name: 'Cancelada',
      value: filtered.filter((bet) => bet.result === 'cancelled').length,
      color: '#6b7280',
    },
  ].filter((item) => item.value > 0);

  const clearFilters = () => {
    setStartDate('');
    setEndDate('');
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Relatórios</h1>
          <p className="mt-1 text-muted-foreground">
            Enxergue lucro, taxa de acerto, ROI e concentração por casa e por conta.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Filtro por período</CardTitle>
            <CardDescription>Use datas para analisar um recorte específico.</CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <label className="space-y-2 text-sm font-medium">
              <div>Data inicial</div>
              <input
                type="date"
                className="h-10 w-full rounded-md border px-3"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>

            <label className="space-y-2 text-sm font-medium">
              <div>Data final</div>
              <input
                type="date"
                className="h-10 w-full rounded-md border px-3"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>

            <div className="flex items-end md:col-span-2">
              <button
                type="button"
                className="h-10 rounded-md border px-4 text-sm font-medium"
                onClick={clearFilters}
              >
                Limpar período
              </button>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Stat title="Apostas" value={String(totalBets)} />
          <Stat title="Total apostado" value={brl(totalStake)} />
          <Stat title="Lucro" value={brl(totalProfit)} positive={totalProfit >= 0} />
          <Stat title="ROI" value={`${roi.toFixed(1)}%`} positive={roi >= 0} />
          <Stat title="Taxa de acerto" value={`${winRate.toFixed(1)}%`} positive={winRate >= 50} />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Stat title="Liquidadas" value={String(settled.length)} />
          <Stat
            title="Lucro médio / liquidada"
            value={brl(avgProfitPerSettledBet)}
            positive={avgProfitPerSettledBet >= 0}
          />
          <Stat
            title="Pendentes"
            value={String(filtered.filter((bet) => bet.result === 'pending').length)}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Distribuição de resultados</CardTitle>
              <CardDescription>Como as apostas se comportaram no período.</CardDescription>
            </CardHeader>

            <CardContent>
              {resultChart.length === 0 ? (
                <div className="flex h-80 items-center justify-center text-muted-foreground">
                  Sem dados para exibir
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie data={resultChart} dataKey="value" nameKey="name" outerRadius={100} label>
                      {resultChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Desempenho por casa</CardTitle>
              <CardDescription>Onde você mais aposta e onde ganha mais.</CardDescription>
            </CardHeader>

            <CardContent>
              {byHouse.length === 0 ? (
                <div className="flex h-80 items-center justify-center text-muted-foreground">
                  Sem dados para exibir
                </div>
              ) : (
                <div className="space-y-3">
                  {byHouse.map((item) => (
                    <div key={item.name} className="rounded-lg border p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold">{item.name}</div>
                          <div className="text-sm text-muted-foreground">{item.count} apostas</div>
                        </div>

                        <div
                          className={`font-semibold ${
                            item.profit >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {brl(item.profit)}
                        </div>
                      </div>

                      <div className="mt-2 text-sm text-muted-foreground">
                        Stake acumulada: {brl(item.stake)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Desempenho por conta</CardTitle>
            <CardDescription>
              Veja o resultado separado por conta da casa, como Bet365 #Lucas.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {byAccount.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-muted-foreground">
                Sem dados para exibir
              </div>
            ) : (
              <div className="space-y-3">
                {byAccount.map((item) => (
                  <div key={item.id} className="rounded-lg border p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-sm text-muted-foreground">{item.count} apostas</div>
                      </div>

                      <div
                        className={`font-semibold ${
                          item.profit >= 0 ? 'text-green-600' : 'text-red-600'
                        }`}
                      >
                        {brl(item.profit)}
                      </div>
                    </div>

                    <div className="mt-2 text-sm text-muted-foreground">
                      Stake acumulada: {brl(item.stake)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}

function Stat({
  title,
  value,
  positive,
}: {
  title: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>

      <CardContent>
        <div
          className={`text-2xl font-bold ${
            positive === undefined ? '' : positive ? 'text-green-600' : 'text-red-600'
          }`}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  );
}