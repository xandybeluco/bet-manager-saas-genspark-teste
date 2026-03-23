import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  useBets,
  useBookmakerAccounts,
  useDeleteBet,
  useOperations,
  useUpdateBetResult,
} from '@/hooks/useBetData';
import { enrichBet, getOperationTypeLabel } from '@/lib/calculations';
import { brl, pct } from '@/lib/format';
import {
  calculateProjectedResultFromRecords,
  type BetRecord,
} from '@/lib/projected-result-adapter';
import type { Bet, BetStatus, BookmakerAccount, Operation } from '@/lib/types';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';

const resultOptions: BetStatus[] = ['pending', 'green', 'red', 'cashout', 'cancelled'];

type OperationRow = {
  id: string;
  operation: Operation | null;
  eventName: string;
  operationDate: string;
  sport: string | null;
  notes: string | null;
  bets: Bet[];
};

type OperationFilter = 'all' | 'open' | 'closed';
type DetailTab = 'summary' | 'bets' | 'scenarios' | 'notes';

type BetRecordSource = Bet & {
  selection_key?: string | null;
  selection?: string | null;
  pick?: string | null;
  outcome?: string | null;
  bet_side?: string | null;
  side?: string | null;
  bet_type?: string | null;
  commission_pct?: number | null;
  commission?: number | null;
  is_freebet?: boolean;
  is_freebet_extraction?: boolean;
};

function getOperationSummary(row: OperationRow) {
  const totalStake = row.bets.reduce((sum, bet) => sum + bet.stake, 0);
  const totalProfit = row.bets.reduce((sum, bet) => sum + bet.net_profit, 0);
  const totalReturn = row.bets.reduce((sum, bet) => sum + bet.gross_return, 0);
  const pendingCount = row.bets.filter((bet) => bet.result === 'pending').length;
  const greenCount = row.bets.filter((bet) => bet.result === 'green').length;
  const redCount = row.bets.filter((bet) => bet.result === 'red').length;
  const cancelledCount = row.bets.filter((bet) => bet.result === 'cancelled').length;
  const cashoutCount = row.bets.filter((bet) => bet.result === 'cashout').length;

  const typeCount = row.bets.reduce<Record<string, number>>((acc, bet) => {
    const key = bet.operation_type || 'simple_bet';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const primaryType =
    Object.entries(typeCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'simple_bet';

  let statusLabel = 'Neutro';
  let statusTone: 'green' | 'red' | 'yellow' | 'gray' = 'gray';

  if (pendingCount > 0) {
    statusLabel = pendingCount === row.bets.length ? 'Em aberto' : `Em aberto (${pendingCount})`;
    statusTone = 'yellow';
  } else if (totalProfit > 0) {
    statusLabel = 'Green';
    statusTone = 'green';
  } else if (totalProfit < 0) {
    statusLabel = 'Red';
    statusTone = 'red';
  }

  return {
    totalStake,
    totalProfit,
    totalReturn,
    pendingCount,
    greenCount,
    redCount,
    cancelledCount,
    cashoutCount,
    primaryType,
    statusLabel,
    statusTone,
  };
}

function mapBetToBetRecord(bet: Bet): BetRecord {
  const source = bet as BetRecordSource;

  const outcomeKey =
    source.outcome_key ||
    source.selection_key ||
    source.selection ||
    source.pick ||
    source.outcome ||
    `${bet.market || 'mercado'}-${bet.bookmaker_name || bet.id}`;

  const outcomeLabel =
    source.outcome_label ||
    source.selection ||
    source.pick ||
    source.outcome ||
    bet.market ||
    'Sem rótulo';

  const betSide =
    source.bet_side ||
    source.side ||
    source.exchange_side ||
    (bet.is_exchange ? 'lay' : 'back');

  return {
    id: bet.id,
    operation_id: bet.operation_id || `legacy-${bet.id}`,
    bookmaker_id: bet.bookmaker_id ?? null,
    bookmaker_name: bet.bookmaker_name ?? null,
    market: bet.market ?? null,
    selection: source.selection ?? source.pick ?? null,
    bet_side: betSide,
    bet_type: source.bet_type ?? null,
    operation_type: bet.operation_type ?? null,
    stake: bet.stake,
    odds: bet.odds,
    commission_pct: source.commission_pct ?? source.commission ?? bet.exchange_commission ?? 0,
    boosted_percentage: bet.boosted_percentage ?? 0,
    exchange_commission: bet.exchange_commission ?? 0,
    is_freebet: source.is_freebet ?? false,
    is_freebet_extraction: source.is_freebet_extraction ?? false,
    outcome_key: outcomeKey,
    outcome_label: outcomeLabel,
  };
}

function getProjectedSummary(row: OperationRow) {
  const records = row.bets.map(mapBetToBetRecord);
  return calculateProjectedResultFromRecords(records);
}

function getStatusClasses(tone: 'green' | 'red' | 'yellow' | 'gray') {
  switch (tone) {
    case 'green':
      return 'border-green-200 bg-green-100 text-green-700';
    case 'red':
      return 'border-red-200 bg-red-100 text-red-700';
    case 'yellow':
      return 'border-yellow-200 bg-yellow-100 text-yellow-800';
    default:
      return 'border-border bg-muted text-muted-foreground';
  }
}

function getProjectedTone(
  minNet: number,
  maxNet: number,
  guaranteedProfit: boolean,
): 'green' | 'red' | 'yellow' | 'gray' {
  if (guaranteedProfit) return 'green';
  if (minNet < 0 && maxNet > 0) return 'yellow';
  if (maxNet <= 0) return 'red';
  if (maxNet > 0) return 'gray';
  return 'gray';
}

function getProjectedLabel(minNet: number, maxNet: number, guaranteedProfit: boolean) {
  if (guaranteedProfit) return 'Green garantido';
  if (minNet < 0 && maxNet > 0) return 'Variável';
  if (maxNet <= 0) return 'Risco de red';
  if (maxNet > 0) return 'Projeção parcial';
  return 'Neutro';
}

function getResultLabel(result: BetStatus) {
  switch (result) {
    case 'pending':
      return 'EM ABERTO';
    case 'green':
      return 'GREEN';
    case 'red':
      return 'RED';
    case 'cashout':
      return 'CASHOUT';
    case 'cancelled':
      return 'CANCELADA';
    default:
      return result;
  }
}

function getResultBadgeClass(result: BetStatus) {
  switch (result) {
    case 'pending':
      return 'border-yellow-200 bg-yellow-100 text-yellow-800';
    case 'green':
      return 'border-green-200 bg-green-100 text-green-700';
    case 'red':
      return 'border-red-200 bg-red-100 text-red-700';
    case 'cashout':
      return 'border-orange-200 bg-orange-100 text-orange-700';
    case 'cancelled':
      return 'border-gray-200 bg-gray-100 text-gray-700';
    default:
      return '';
  }
}

function getResultButtonVariant(current: BetStatus, target: BetStatus) {
  return current === target ? 'default' : 'outline';
}

function getRowStatus(row: OperationRow): BetStatus {
  if (row.bets.some((bet) => bet.result === 'pending')) return 'pending';

  const totalProfit = row.bets.reduce((sum, bet) => sum + bet.net_profit, 0);

  if (row.bets.some((bet) => bet.result === 'cashout')) return 'cashout';
  if (totalProfit > 0) return 'green';
  if (totalProfit < 0) return 'red';
  if (row.bets.every((bet) => bet.result === 'cancelled')) return 'cancelled';

  return 'cancelled';
}

function sortRows(rows: OperationRow[]) {
  return [...rows].sort((a, b) => {
    const aPending = getRowStatus(a) === 'pending' ? 0 : 1;
    const bPending = getRowStatus(b) === 'pending' ? 0 : 1;

    if (aPending !== bPending) return aPending - bPending;

    if (a.operationDate === b.operationDate) {
      const aTime = a.operation?.created_at || a.bets[0]?.created_at || '';
      const bTime = b.operation?.created_at || b.bets[0]?.created_at || '';
      return bTime.localeCompare(aTime);
    }

    return b.operationDate.localeCompare(a.operationDate);
  });
}

function getAccountLabel(bet: Bet, bookmakerAccounts: BookmakerAccount[]) {
  if (!bet.bookmaker_account_id) return '—';

  const account = bookmakerAccounts.find((item) => item.id === bet.bookmaker_account_id);

  if (!account) return '—';

  return bet.bookmaker_name ? `${bet.bookmaker_name} #${account.account_name}` : account.account_name;
}

export default function Operations() {
  const [, setLocation] = useLocation();
  const { data: bets = [], isLoading: betsLoading } = useBets();
  const { data: operations = [], isLoading: operationsLoading } = useOperations();
  const { data: bookmakerAccounts = [] } = useBookmakerAccounts();
  const updateResult = useUpdateBetResult();
  const deleteBet = useDeleteBet();

  const [selectedOperationId, setSelectedOperationId] = useState<string | null>(null);
  const [selectedOperationSnapshot, setSelectedOperationSnapshot] = useState<OperationRow | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('summary');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OperationFilter>('all');

  const groupedBase = useMemo(() => {
    const map = new Map<string, OperationRow>();

    operations.forEach((operation) => {
      map.set(operation.id, {
        id: operation.id,
        operation,
        eventName: operation.event_name,
        operationDate: operation.operation_date,
        sport: operation.sport ?? null,
        notes: operation.notes ?? null,
        bets: [],
      });
    });

    bets.forEach((bet) => {
      const key = bet.operation_id || `legacy-${bet.id}`;
      const existing = map.get(key);

      if (existing) {
        existing.bets.push(bet);
        return;
      }

      map.set(key, {
        id: key,
        operation: null,
        eventName: bet.event_name,
        operationDate: bet.bet_date,
        sport: bet.sport,
        notes: bet.notes,
        bets: [bet],
      });
    });

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        bets: [...row.bets].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      }))
      .filter((row) => row.bets.length > 0);
  }, [bets, operations]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();

    let rows = [...groupedBase];

    if (q) {
      rows = rows.filter((row) => {
        const haystack = [
          row.eventName,
          row.sport,
          row.notes,
          ...row.bets.map((bet) => bet.bookmaker_name),
          ...row.bets.map((bet) => getAccountLabel(bet, bookmakerAccounts)),
          ...row.bets.map((bet) => bet.market),
          ...row.bets.map((bet) => getOperationTypeLabel(bet.operation_type)),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return haystack.includes(q);
      });
    }

    if (filter === 'open') {
      rows = rows.filter((row) => getRowStatus(row) === 'pending');
    } else if (filter === 'closed') {
      rows = rows.filter((row) => getRowStatus(row) !== 'pending');
    }

    return sortRows(rows);
  }, [groupedBase, search, filter, bookmakerAccounts]);

  useEffect(() => {
    if (!selectedOperationId) {
      setSelectedOperationSnapshot(null);
      return;
    }

    const fresh = groupedBase.find((row) => row.id === selectedOperationId) ?? null;
    setSelectedOperationSnapshot((prev) => {
      if (!fresh) return null;
      if (!prev) return fresh;

      return prev.id === fresh.id
        ? {
            ...fresh,
            bets: prev.bets.length === fresh.bets.length ? prev.bets : fresh.bets,
          }
        : fresh;
    });
  }, [selectedOperationId, groupedBase]);

  const selectedOperation = selectedOperationSnapshot;

  const openCount = useMemo(
    () => groupedBase.filter((row) => getRowStatus(row) === 'pending').length,
    [groupedBase],
  );

  const closedCount = useMemo(
    () => groupedBase.filter((row) => getRowStatus(row) !== 'pending').length,
    [groupedBase],
  );

  const loading = betsLoading || operationsLoading;

  const updateSelectedOperation = (updater: (row: OperationRow) => OperationRow | null) => {
    setSelectedOperationSnapshot((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Operações</h1>
            <p className="mt-1 text-muted-foreground">
              Cada linha representa uma oportunidade completa, com todas as apostas vinculadas.
            </p>
          </div>

          <input
            className="h-10 rounded-md border px-3 md:w-96"
            placeholder="Buscar por evento, casa, conta, mercado, tipo ou observação"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>
              Todas
            </Button>
            <Button variant={filter === 'open' ? 'default' : 'outline'} onClick={() => setFilter('open')}>
              Em aberto ({openCount})
            </Button>
            <Button
              variant={filter === 'closed' ? 'default' : 'outline'}
              onClick={() => setFilter('closed')}
            >
              Finalizadas ({closedCount})
            </Button>
          </div>

          <div className="text-sm text-muted-foreground">
            Apostas em aberto: <span className="font-semibold text-foreground">{openCount}</span>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Lista de operações</CardTitle>
            <CardDescription>{grouped.length} operação(ões)</CardDescription>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="py-8 text-center text-muted-foreground">Carregando...</div>
            ) : grouped.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">Nenhuma operação encontrada.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="px-2 py-3 text-left">Data</th>
                      <th className="px-2 py-3 text-left">Evento</th>
                      <th className="px-2 py-3 text-left">Tipo</th>
                      <th className="px-2 py-3 text-center">Qtd. apostas</th>
                      <th className="px-2 py-3 text-right">Exposição</th>
                      <th className="px-2 py-3 text-right">Proj. mín.</th>
                      <th className="px-2 py-3 text-right">Proj. máx.</th>
                      <th className="px-2 py-3 text-center">Status real</th>
                      <th className="px-2 py-3 text-center">Status proj.</th>
                      <th className="px-2 py-3 text-right"></th>
                    </tr>
                  </thead>

                  <tbody>
                    {grouped.map((row) => {
                      const summary = getOperationSummary(row);
                      const projected = getProjectedSummary(row);
                      const projectedTone = getProjectedTone(
                        projected.min_net,
                        projected.max_net,
                        projected.guaranteed_profit,
                      );
                      const projectedLabel = getProjectedLabel(
                        projected.min_net,
                        projected.max_net,
                        projected.guaranteed_profit,
                      );
                      const rowStatus = getRowStatus(row);
                      const isSelected = selectedOperationId === row.id;

                      return (
                        <tr
                          key={row.id}
                          className={`cursor-pointer border-b transition-colors hover:bg-muted/50 ${
                            isSelected ? 'bg-muted/40' : ''
                          }`}
                          onClick={() => {
                            setSelectedOperationId((prev) => (prev === row.id ? null : row.id));
                            setDetailTab('summary');
                          }}
                        >
                          <td className="px-2 py-3">
                            {new Date(row.operationDate).toLocaleDateString('pt-BR')}
                          </td>

                          <td className="px-2 py-3">
                            <div className="font-medium">{row.eventName}</div>
                            <div className="text-xs text-muted-foreground">{row.sport || '—'}</div>
                          </td>

                          <td className="px-2 py-3">
                            <Badge variant="outline">{getOperationTypeLabel(summary.primaryType)}</Badge>
                          </td>

                          <td className="px-2 py-3 text-center">{row.bets.length}</td>

                          <td className="px-2 py-3 text-right font-medium">
                            {brl(projected.total_exposure)}
                          </td>

                          <td
                            className={`px-2 py-3 text-right font-semibold ${
                              projected.min_net >= 0 ? 'text-green-600' : 'text-red-600'
                            }`}
                          >
                            {brl(projected.min_net)}
                          </td>

                          <td
                            className={`px-2 py-3 text-right font-semibold ${
                              projected.max_net >= 0 ? 'text-green-600' : 'text-red-600'
                            }`}
                          >
                            {brl(projected.max_net)}
                          </td>

                          <td className="px-2 py-3 text-center">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${getResultBadgeClass(
                                rowStatus,
                              )}`}
                            >
                              {getResultLabel(rowStatus)}
                            </span>
                          </td>

                          <td className="px-2 py-3 text-center">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${getStatusClasses(
                                projectedTone,
                              )}`}
                            >
                              {projectedLabel}
                            </span>
                          </td>

                          <td className="px-2 py-3 text-right">
                            {isSelected ? (
                              <ChevronDown className="inline-block h-4 w-4 text-foreground" />
                            ) : (
                              <ChevronRight className="inline-block h-4 w-4 text-muted-foreground" />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {selectedOperation && (
          <OperationDetailsPanel
            row={selectedOperation}
            detailTab={detailTab}
            setDetailTab={setDetailTab}
            onClose={() => {
              setSelectedOperationId(null);
              setSelectedOperationSnapshot(null);
            }}
            onEditOperation={() => {
              if (!selectedOperation.operation?.id) {
                toast.error('Essa operação não pode ser editada.');
                return;
              }

              setLocation(`/operations/${selectedOperation.operation.id}/edit`);
            }}
            updateSelectedOperation={updateSelectedOperation}
            updateResult={updateResult}
            deleteBet={deleteBet}
            bookmakerAccounts={bookmakerAccounts}
          />
        )}
      </div>
    </DashboardLayout>
  );
}

function OperationDetailsPanel({
  row,
  detailTab,
  setDetailTab,
  onClose,
  onEditOperation,
  updateSelectedOperation,
  updateResult,
  deleteBet,
  bookmakerAccounts,
}: {
  row: OperationRow;
  detailTab: DetailTab;
  setDetailTab: (tab: DetailTab) => void;
  onClose: () => void;
  onEditOperation: () => void;
  updateSelectedOperation: (updater: (row: OperationRow) => OperationRow | null) => void;
  updateResult: ReturnType<typeof useUpdateBetResult>;
  deleteBet: ReturnType<typeof useDeleteBet>;
  bookmakerAccounts: BookmakerAccount[];
}) {
  const summary = getOperationSummary(row);
  const projected = getProjectedSummary(row);
  const projectedTone = getProjectedTone(
    projected.min_net,
    projected.max_net,
    projected.guaranteed_profit,
  );
  const projectedLabel = getProjectedLabel(
    projected.min_net,
    projected.max_net,
    projected.guaranteed_profit,
  );
  const rowStatus = getRowStatus(row);

  return (
    <Card className="overflow-hidden border-0 shadow-sm">
      <div className="border-b bg-white">
        <div className="space-y-5 px-5 py-5 md:px-6 xl:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Pill>
                  <CalendarDays className="h-4 w-4" />
                  {new Date(row.operationDate).toLocaleDateString('pt-BR')}
                </Pill>

                <Pill>{row.sport || 'Sem esporte'}</Pill>

                <Badge variant="outline" className={getResultBadgeClass(rowStatus)}>
                  {getResultLabel(rowStatus)}
                </Badge>

                <Badge variant="outline" className={getStatusClasses(projectedTone)}>
                  {projectedLabel}
                </Badge>

                <Badge variant="outline">{getOperationTypeLabel(summary.primaryType)}</Badge>
              </div>

              <div className="mt-4">
                <h2 className="text-3xl font-bold tracking-tight">{row.eventName}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Painel detalhado da operação selecionada.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant={detailTab === 'summary' ? 'default' : 'outline'}
                onClick={() => setDetailTab('summary')}
              >
                Resumo
              </Button>
              <Button
                variant={detailTab === 'bets' ? 'default' : 'outline'}
                onClick={() => setDetailTab('bets')}
              >
                Apostas
              </Button>
              <Button
                variant={detailTab === 'scenarios' ? 'default' : 'outline'}
                onClick={() => setDetailTab('scenarios')}
              >
                Cenários
              </Button>
              <Button
                variant={detailTab === 'notes' ? 'default' : 'outline'}
                onClick={() => setDetailTab('notes')}
              >
                Observações
              </Button>

              {row.operation?.id ? (
                <Button variant="outline" onClick={onEditOperation}>
                  Editar operação
                </Button>
              ) : null}

              <Button variant="ghost" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <HeroMetric
              icon={<ShieldAlert className="h-4 w-4" />}
              label="Exposição"
              value={brl(projected.total_exposure)}
            />
            <HeroMetric
              icon={<CircleDollarSign className="h-4 w-4" />}
              label="Proj. mínima"
              value={brl(projected.min_net)}
              valueClassName={projected.min_net >= 0 ? 'text-green-600' : 'text-red-600'}
            />
            <HeroMetric
              icon={<Trophy className="h-4 w-4" />}
              label="Proj. máxima"
              value={brl(projected.max_net)}
              valueClassName={projected.max_net >= 0 ? 'text-green-600' : 'text-red-600'}
            />
            <HeroMetric
              icon={<CircleDollarSign className="h-4 w-4" />}
              label="Lucro real"
              value={brl(summary.totalProfit)}
              valueClassName={summary.totalProfit >= 0 ? 'text-green-600' : 'text-red-600'}
            />
          </div>
        </div>
      </div>

      <div className="px-5 py-5 md:px-6 xl:px-8">
        {detailTab === 'summary' && (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_360px]">
            <Card className="rounded-3xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Resumo da operação</CardTitle>
                <CardDescription>Visão geral consolidada desta oportunidade</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <SummaryBox
                    label="Data"
                    value={new Date(row.operationDate).toLocaleDateString('pt-BR')}
                  />
                  <SummaryBox label="Esporte" value={row.sport || '—'} />
                  <SummaryBox
                    label="Tipo principal"
                    value={getOperationTypeLabel(summary.primaryType)}
                  />
                  <SummaryBox label="Qtd. apostas" value={String(row.bets.length)} />
                  <SummaryBox label="Stake somada" value={brl(summary.totalStake)} />
                  <SummaryBox label="Retorno real" value={brl(summary.totalReturn)} />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Status e desempenho</CardTitle>
                <CardDescription>Projeção, ROI e leitura do resultado real</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <SummaryBox
                    label="Proj. mínimo"
                    value={brl(projected.min_net)}
                    valueClassName={projected.min_net >= 0 ? 'text-green-600' : 'text-red-600'}
                  />
                  <SummaryBox
                    label="Proj. máximo"
                    value={brl(projected.max_net)}
                    valueClassName={projected.max_net >= 0 ? 'text-green-600' : 'text-red-600'}
                  />
                  <SummaryBox label="ROI mínimo" value={pct(projected.min_roi_pct)} />
                  <SummaryBox
                    label="Lucro real"
                    value={brl(summary.totalProfit)}
                    valueClassName={summary.totalProfit >= 0 ? 'text-green-600' : 'text-red-600'}
                  />
                  <SummaryBox label="Pendentes" value={String(summary.pendingCount)} />

                  <div className="rounded-2xl border bg-muted/20 p-4">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Status projetado
                    </div>
                    <div className="mt-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusClasses(
                          projectedTone,
                        )}`}
                      >
                        {projectedLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl xl:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Status das apostas</CardTitle>
                <CardDescription>
                  Distribuição atual dos resultados dentro da operação
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <SummaryBox label="Greens" value={String(summary.greenCount)} />
                  <SummaryBox label="Reds" value={String(summary.redCount)} />
                  <SummaryBox label="Pendentes" value={String(summary.pendingCount)} />
                  <SummaryBox
                    label="Cancel. / Cashout"
                    value={`${summary.cancelledCount} / ${summary.cashoutCount}`}
                  />
                  <SummaryBox label="Status real" value={summary.statusLabel} />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {detailTab === 'scenarios' && (
          <Card className="rounded-3xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Cenários projetados</CardTitle>
              <CardDescription>
                Resultado estimado de cada cenário possível da operação
              </CardDescription>
            </CardHeader>
            <CardContent>
              {projected.scenarios.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  Nenhum cenário projetado disponível.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {projected.scenarios.map((scenario) => (
                    <div key={scenario.outcome_key} className="rounded-2xl border bg-muted/10 p-4">
                      <div className="text-xs uppercase tracking-wide text-muted-foreground">
                        Cenário
                      </div>
                      <div className="mt-1 text-base font-semibold">{scenario.outcome_label}</div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <SummaryMini label="Retorno bruto" value={brl(scenario.gross_return)} />
                        <SummaryMini
                          label="Líquido"
                          value={brl(scenario.net_result)}
                          valueClassName={scenario.net_result >= 0 ? 'text-green-600' : 'text-red-600'}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {detailTab === 'notes' && (
          <Card className="rounded-3xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Observações</CardTitle>
              <CardDescription>Anotações vinculadas a esta operação</CardDescription>
            </CardHeader>
            <CardContent>
              {row.notes ? (
                <div className="rounded-2xl bg-muted/20 p-4 text-sm leading-relaxed">{row.notes}</div>
              ) : (
                <div className="text-sm text-muted-foreground">
                  Nenhuma observação cadastrada.
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {detailTab === 'bets' && (
          <div className="space-y-4">
            {row.bets.map((bet, index) => (
              <BetDetailsCard
                key={bet.id}
                bet={bet}
                index={index}
                bookmakerAccounts={bookmakerAccounts}
                updateResult={updateResult}
                deleteBet={deleteBet}
                updateSelectedOperation={updateSelectedOperation}
                onClose={onClose}
              />
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function BetDetailsCard({
  bet,
  index,
  bookmakerAccounts,
  updateResult,
  deleteBet,
  updateSelectedOperation,
  onClose,
}: {
  bet: Bet;
  index: number;
  bookmakerAccounts: BookmakerAccount[];
  updateResult: ReturnType<typeof useUpdateBetResult>;
  deleteBet: ReturnType<typeof useDeleteBet>;
  updateSelectedOperation: (updater: (row: OperationRow) => OperationRow | null) => void;
  onClose: () => void;
}) {
  const [cashoutInput, setCashoutInput] = useState(
    bet.cashout_amount != null ? String(bet.cashout_amount) : '',
  );

  useEffect(() => {
    setCashoutInput(bet.cashout_amount != null ? String(bet.cashout_amount) : '');
  }, [bet.cashout_amount, bet.id]);

  const parsedCashout = Number(String(cashoutInput).replace(',', '.'));
  const hasValidCashout = Number.isFinite(parsedCashout) && parsedCashout >= 0;

  const saveStatus = async (status: BetStatus) => {
    try {
      if (status === 'cashout') {
        if (!hasValidCashout) {
          toast.error('Informe um valor válido para o cashout.');
          return;
        }

        const updatedBet = enrichBet({
          ...bet,
          result: 'cashout',
          cashout_amount: parsedCashout,
        }) as Bet;

        await updateResult.mutateAsync({
          ...bet,
          result: 'cashout',
          cashout_amount: parsedCashout,
        });

        updateSelectedOperation((prev) => {
          const updated = prev.bets.map((item) => (item.id === bet.id ? updatedBet : item));
          return { ...prev, bets: updated };
        });

        toast.success('Cashout atualizado.');
        return;
      }

      const updatedBet = enrichBet({
        ...bet,
        result: status,
        cashout_amount: bet.cashout_amount ?? null,
      }) as Bet;

      await updateResult.mutateAsync({
        ...bet,
        result: status,
        cashout_amount: bet.cashout_amount ?? null,
      });

      updateSelectedOperation((prev) => {
        const updated = prev.bets.map((item) => (item.id === bet.id ? updatedBet : item));
        return { ...prev, bets: updated };
      });

      toast.success('Status atualizado.');
    } catch (error: any) {
      toast.error(error?.message || 'Erro ao atualizar status.');
    }
  };

  return (
    <Card className="overflow-hidden rounded-3xl">
      <CardContent className="p-0">
        <div className="border-b bg-card px-5 py-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SoftTag>Aposta #{index + 1}</SoftTag>

                <Badge variant="outline">{getOperationTypeLabel(bet.operation_type)}</Badge>

                <Badge variant="outline" className={getResultBadgeClass(bet.result)}>
                  {getResultLabel(bet.result)}
                </Badge>

                {bet.is_exchange ? <Badge variant="outline">Exchange</Badge> : null}

                {bet.bookmaker_account_id ? (
                  <Badge variant="outline">{getAccountLabel(bet, bookmakerAccounts)}</Badge>
                ) : null}
              </div>

              <div className="mt-4">
                <div className="text-2xl font-bold tracking-tight">
                  {bet.bookmaker_name || 'Casa não informada'}
                </div>
                <div className="mt-1 text-base text-muted-foreground">
                  {bet.market || 'Mercado não informado'}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[420px]">
              <MetricInline label="Retorno" value={brl(bet.gross_return)} />
              <MetricInline
                label="Lucro"
                value={brl(bet.net_profit)}
                valueClassName={bet.net_profit >= 0 ? 'text-green-600' : 'text-red-600'}
              />
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <SummaryBox label="Casa" value={bet.bookmaker_name || '—'} />
            <SummaryBox label="Conta" value={getAccountLabel(bet, bookmakerAccounts)} />
            <SummaryBox label="Mercado" value={bet.market || '—'} />
            <SummaryBox label="Stake" value={brl(bet.stake)} />
            <SummaryBox label="Odd base" value={bet.odds.toFixed(2)} />
            <SummaryBox label="Odd final" value={(bet.boosted_odds ?? bet.odds).toFixed(2)} />
          </div>

          {bet.notes && (
            <div className="rounded-2xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Observação:</span> {bet.notes}
            </div>
          )}

          {(bet.result === 'cashout' || cashoutInput) && (
            <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <SummaryBox
                  label="Valor do cashout"
                  value={brl(hasValidCashout ? parsedCashout : 0)}
                />
                <div className="space-y-2">
                  <div className="text-sm font-medium">Editar valor do cashout</div>
                  <input
                    className="h-10 w-full rounded-md border bg-background px-3"
                    type="number"
                    step="0.01"
                    value={cashoutInput}
                    onChange={(e) => setCashoutInput(e.target.value)}
                    placeholder="Ex: 79.42"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border bg-muted/10 p-4">
            <div className="mb-3 text-sm font-semibold">Alterar status dessa aposta</div>

            {bet.result !== 'cashout' && (
              <div className="mb-4 rounded-xl border border-dashed bg-background p-4">
                <div className="mb-2 text-sm font-medium">Valor recebido no cashout</div>
                <input
                  className="h-10 w-full rounded-md border bg-background px-3"
                  type="number"
                  step="0.01"
                  value={cashoutInput}
                  onChange={(e) => setCashoutInput(e.target.value)}
                  placeholder="Preencha para usar no botão CASHOUT"
                />
                <div className="mt-2 text-xs text-muted-foreground">
                  Exemplo: stake 50 e cashout 79,42 = lucro real de 29,42.
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {resultOptions.map((status) => (
                <Button
                  key={status}
                  variant={getResultButtonVariant(bet.result, status)}
                  size="sm"
                  className="rounded-full"
                  onClick={() => saveStatus(status)}
                >
                  {getResultLabel(status)}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              variant="destructive"
              className="rounded-full"
              onClick={async () => {
                if (!confirm('Excluir essa aposta?')) return;

                try {
                  await deleteBet.mutateAsync(bet.id);

                  let shouldClose = false;

                  updateSelectedOperation((prev) => {
                    const remaining = prev.bets.filter((item) => item.id !== bet.id);

                    if (remaining.length === 0) {
                      shouldClose = true;
                      return null;
                    }

                    return { ...prev, bets: remaining };
                  });

                  if (shouldClose) onClose();

                  toast.success('Aposta excluída.');
                } catch (error: any) {
                  toast.error(error?.message || 'Erro ao excluir aposta.');
                }
              }}
            >
              Excluir aposta
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm text-muted-foreground">
      {children}
    </span>
  );
}

function SoftTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
      {children}
    </span>
  );
}

function HeroMetric({
  icon,
  label,
  value,
  valueClassName = '',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border bg-background p-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
        <span>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div
        className={`mt-3 break-words text-3xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] ${valueClassName}`}
      >
        {value}
      </div>
    </div>
  );
}

function MetricInline({
  label,
  value,
  valueClassName = '',
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border bg-background p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-2 text-2xl font-bold ${valueClassName}`}>{value}</div>
    </div>
  );
}

function SummaryBox({
  label,
  value,
  valueClassName = '',
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border bg-background p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div
        className={`mt-2 break-words text-base font-semibold leading-snug [overflow-wrap:anywhere] ${valueClassName}`}
      >
        {value}
      </div>
    </div>
  );
}

function SummaryMini({
  label,
  value,
  valueClassName = '',
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-2xl border bg-background p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div
        className={`mt-1 break-words text-sm font-semibold [overflow-wrap:anywhere] ${valueClassName}`}
      >
        {value}
      </div>
    </div>
  );
}