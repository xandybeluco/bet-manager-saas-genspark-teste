import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BadgeDollarSign,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  AlertTriangle,
  Building2,
  Filter,
} from 'lucide-react';

import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import {
  useAddBookmakerAccount,
  useAddMovement,
  useBets,
  useBookmakerAccounts,
  useBookmakers,
  useDeleteBookmakerAccount,
  useMovements,
  useUpdateBookmakerAccount,
} from '@/hooks/useBetData';
import { usePlanGuard } from '@/hooks/usePlanGuard';
import { isFreebetExtraction, toNumber } from '@/lib/calculations';
import type { Bet, BookmakerAccount, Movement } from '@/lib/types';

const WEEKLY_TARGET = 1500;

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v || 0);

function isBet365(name: string) {
  return name.toLowerCase().includes('bet365');
}

function getStartOfWeekISO() {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 6 : day - 1;

  const start = new Date(now);
  start.setDate(now.getDate() - diff);
  start.setHours(0, 0, 0, 0);

  return start.toISOString().slice(0, 10);
}

function getBetExposureForAccountPage(bet: Bet) {
  if (isFreebetExtraction(bet.operation_type)) return 0;

  const anyBet = bet as any;
  return toNumber(anyBet.exposure, toNumber(anyBet.liability, toNumber(bet.stake)));
}

function calculateRealBalance(account: BookmakerAccount, bets: Bet[], movements: Movement[]) {
  const relatedBets = bets.filter((b) => b.bookmaker_account_id === account.id);
  const relatedMovements = movements.filter((m) => m.bookmaker_account_id === account.id);

  const movementImpact = relatedMovements.reduce((acc, mv) => {
    const amount = toNumber(mv.amount);
    return mv.type === 'withdraw' ? acc - amount : acc + amount;
  }, 0);

  const pendingExposure = relatedBets.reduce((acc, bet) => {
    if (bet.result === 'pending') return acc + getBetExposureForAccountPage(bet);
    return acc;
  }, 0);

  const settled = relatedBets.reduce((acc, bet) => {
    if (bet.result === 'pending') return acc;
    return acc + toNumber(bet.net_profit);
  }, 0);

  return toNumber(account.balance) + movementImpact - pendingExposure + settled;
}

function getWeeklyTurnover(accountId: string, bets: Bet[]) {
  const start = getStartOfWeekISO();

  return bets
    .filter((bet) => bet.bookmaker_account_id === accountId && bet.bet_date >= start)
    .reduce((sum, bet) => sum + toNumber(bet.stake), 0);
}

function getPendingExposure(accountId: string, bets: Bet[]) {
  return bets
    .filter((bet) => bet.bookmaker_account_id === accountId && bet.result === 'pending')
    .reduce((sum, bet) => sum + getBetExposureForAccountPage(bet), 0);
}

function getProgressPercent(v: number) {
  return Math.min(100, (v / WEEKLY_TARGET) * 100);
}

function getProgressClass(v: number) {
  if (v >= WEEKLY_TARGET) return 'bg-green-500';
  if (v >= WEEKLY_TARGET * 0.8) return 'bg-amber-500';
  return 'bg-blue-500';
}

function getHouseProgressPercent(v: number, houseName: string) {
  if (!isBet365(houseName)) return 0;
  return Math.min(100, (v / WEEKLY_TARGET) * 100);
}

type AccountRow = BookmakerAccount & {
  bookmakerName: string;
  realBalance: number;
  weekly: number;
  exposure: number;
  percent: number;
  remaining: number;
};

type GroupRow = {
  bookmaker: {
    id: string;
    name: string;
  };
  accounts: AccountRow[];
  totalBalance: number;
  totalWeekly: number;
  totalExposure: number;
  totalRemaining: number;
  percent: number;
};

function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: any;
}) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm text-muted-foreground">{title}</div>
            <div className="text-2xl font-bold tracking-tight">{value}</div>
            {subtitle ? <div className="text-xs text-muted-foreground">{subtitle}</div> : null}
          </div>

          <div className="rounded-xl border bg-background p-2.5">
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function BookmakerAccounts() {
  const { data: bookmakers = [] } = useBookmakers();
  const { data: accounts = [] } = useBookmakerAccounts();
  const { data: bets = [] } = useBets();
  const { data: movements = [] } = useMovements();

  const { canCreateBookmakerAccount, saas } = usePlanGuard({
    bookmakerAccountCount: accounts.length,
  });

  const addAccount = useAddBookmakerAccount();
  const addMovement = useAddMovement();
  const deleteAccount = useDeleteBookmakerAccount();
  const updateAccount = useUpdateBookmakerAccount();

  const [bookmakerId, setBookmakerId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [balance, setBalance] = useState('');
  const [notes, setNotes] = useState('');

  const [query, setQuery] = useState('');
  const [filterBookmaker, setFilterBookmaker] = useState('');

  const [selectedAccount, setSelectedAccount] = useState<AccountRow | null>(null);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const [adjustType, setAdjustType] = useState<'add' | 'subtract' | 'set'>('add');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  const [editBookmakerId, setEditBookmakerId] = useState('');
  const [editAccountName, setEditAccountName] = useState('');
  const [editBalance, setEditBalance] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const stats = useMemo<GroupRow[]>(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return bookmakers
      .map((b) => {
        const list = accounts
          .filter((a) => a.bookmaker_id === b.id)
          .map((a) => {
            const realBalance = calculateRealBalance(a, bets, movements);
            const weekly = getWeeklyTurnover(a.id, bets);
            const exposure = getPendingExposure(a.id, bets);
            const percent = getProgressPercent(weekly);

            return {
              ...a,
              bookmakerName: b.name,
              realBalance,
              weekly,
              exposure,
              percent,
              remaining: Math.max(0, WEEKLY_TARGET - weekly),
            };
          })
          .filter((a) => {
            const matchesBookmaker = !filterBookmaker || a.bookmaker_id === filterBookmaker;
            const matchesQuery =
              !normalizedQuery ||
              a.account_name?.toLowerCase().includes(normalizedQuery) ||
              a.bookmakerName?.toLowerCase().includes(normalizedQuery) ||
              a.notes?.toLowerCase().includes(normalizedQuery);

            return matchesBookmaker && matchesQuery;
          });

        const totalBalance = list.reduce((sum, a) => sum + a.realBalance, 0);
        const totalWeekly = list.reduce((sum, a) => sum + a.weekly, 0);
        const totalExposure = list.reduce((sum, a) => sum + a.exposure, 0);
        const totalRemaining = list.reduce((sum, a) => sum + a.remaining, 0);

        return {
          bookmaker: b,
          accounts: list,
          totalBalance,
          totalWeekly,
          totalExposure,
          totalRemaining,
          percent: getHouseProgressPercent(totalWeekly, b.name),
        };
      })
      .filter((g) => g.accounts.length > 0);
  }, [bookmakers, accounts, bets, movements, query, filterBookmaker]);

  const summary = useMemo(() => {
    const allAccounts = stats.flatMap((g) => g.accounts);

    const totalRealBalance = allAccounts.reduce((sum, a) => sum + a.realBalance, 0);
    const totalExposure = allAccounts.reduce((sum, a) => sum + a.exposure, 0);
    const totalWeekly = allAccounts.reduce((sum, a) => sum + a.weekly, 0);
    const totalBaseBalance = allAccounts.reduce((sum, a) => sum + toNumber(a.balance), 0);
    const availableBalance = totalRealBalance - totalExposure;

    const totalBet365Weekly = stats
      .filter((g) => isBet365(g.bookmaker.name))
      .reduce((sum, g) => sum + g.totalWeekly, 0);

    const bet365Remaining = Math.max(0, WEEKLY_TARGET - totalBet365Weekly);

    return {
      totalAccounts: allAccounts.length,
      totalRealBalance,
      totalExposure,
      totalWeekly,
      totalBaseBalance,
      availableBalance,
      totalBet365Weekly,
      bet365Remaining,
    };
  }, [stats]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();

    if (!bookmakerId) {
      toast.error('Selecione a casa.');
      return;
    }

    if (!accountName.trim()) {
      toast.error('Informe o nome da conta.');
      return;
    }

    if (!canCreateBookmakerAccount.allowed) {
      toast.error(canCreateBookmakerAccount.reason || 'Limite do plano atingido.');
      return;
    }

    try {
      await addAccount.mutateAsync({
        bookmaker_id: bookmakerId,
        account_name: accountName.trim(),
        balance: Number(balance || 0),
        notes: notes || null,
      });

      setBookmakerId('');
      setAccountName('');
      setBalance('');
      setNotes('');

      toast.success('Conta criada.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao criar conta.');
    }
  }

  function openAdjustModal(account: AccountRow) {
    setSelectedAccount(account);
    setAdjustType('add');
    setAdjustAmount('');
    setAdjustNotes('');
    setAdjustOpen(true);
  }

  function openEditModal(account: AccountRow) {
    setSelectedAccount(account);
    setEditBookmakerId(account.bookmaker_id);
    setEditAccountName(account.account_name || '');
    setEditBalance(String(toNumber(account.balance)));
    setEditNotes(account.notes || '');
    setEditOpen(true);
  }

  async function handleAdjustBalance() {
    if (!selectedAccount) return;

    const amount = toNumber(adjustAmount);
    if (amount <= 0) {
      toast.error('Informe um valor válido para o ajuste.');
      return;
    }

    try {
      if (adjustType === 'set') {
        const currentBaseBalance = toNumber(selectedAccount.balance);
        const diff = amount - currentBaseBalance;

        if (diff !== 0) {
          await addMovement.mutateAsync({
            bookmaker_account_id: selectedAccount.id,
            bookmaker_id: selectedAccount.bookmaker_id,
            bookmaker_name: selectedAccount.bookmakerName,
            movement_date: new Date().toISOString().slice(0, 10),
            type: diff >= 0 ? 'deposit' : 'withdraw',
            amount: Math.abs(diff),
            notes:
              adjustNotes?.trim() ||
              `Ajuste manual para saldo base ${brl(amount)} (antes ${brl(currentBaseBalance)})`,
          });
        }
      } else {
        await addMovement.mutateAsync({
          bookmaker_account_id: selectedAccount.id,
          bookmaker_id: selectedAccount.bookmaker_id,
          bookmaker_name: selectedAccount.bookmakerName,
          movement_date: new Date().toISOString().slice(0, 10),
          type: adjustType === 'add' ? 'deposit' : 'withdraw',
          amount,
          notes:
            adjustNotes?.trim() ||
            (adjustType === 'add'
              ? 'Ajuste manual de saldo (+)'
              : 'Ajuste manual de saldo (-)'),
        });
      }

      setAdjustOpen(false);
      setSelectedAccount(null);
      toast.success('Saldo ajustado com sucesso.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao ajustar saldo.');
    }
  }

  async function handleEditAccount() {
    if (!selectedAccount) return;

    if (!editBookmakerId) {
      toast.error('Selecione a casa.');
      return;
    }

    if (!editAccountName.trim()) {
      toast.error('Informe o nome da conta.');
      return;
    }

    try {
      await updateAccount.mutateAsync({
        id: selectedAccount.id,
        bookmaker_id: editBookmakerId,
        account_name: editAccountName.trim(),
        balance: toNumber(editBalance),
        notes: editNotes || null,
      });

      setEditOpen(false);
      setSelectedAccount(null);
      toast.success('Conta atualizada com sucesso.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao editar conta.');
    }
  }

  async function handleDeleteAccount(account: AccountRow) {
    const hasBets = bets.some((b) => b.bookmaker_account_id === account.id);
    const hasMovements = movements.some((m) => m.bookmaker_account_id === account.id);

    if (hasBets || hasMovements) {
      toast.error('Essa conta já possui apostas ou movimentações vinculadas e não pode ser excluída.');
      return;
    }

    const confirmed = window.confirm(
      `Tem certeza que deseja excluir a conta "${account.account_name}" da casa "${account.bookmakerName}"?`,
    );

    if (!confirmed) return;

    try {
      await deleteAccount.mutateAsync(account.id);
      toast.success('Conta excluída com sucesso.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir conta.');
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Contas das casas</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie saldos, metas semanais e ajustes das contas por casa.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Seu plano</CardTitle>
          </CardHeader>

          <CardContent className="flex flex-col gap-2 text-sm">
            <div>
              <span className="font-medium">Plano atual:</span> {saas.plan.toUpperCase()}
            </div>

            <div>
              <span className="font-medium">Contas cadastradas:</span> {accounts.length}
              {saas.limits.maxBookmakerAccounts != null
                ? ` / ${saas.limits.maxBookmakerAccounts}`
                : ' / ilimitado'}
            </div>

            {!canCreateBookmakerAccount.allowed && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                {canCreateBookmakerAccount.reason}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Saldo real total"
            value={brl(summary.totalRealBalance)}
            subtitle={`${summary.totalAccounts} conta(s) encontrada(s)`}
            icon={Wallet}
          />
          <SummaryCard
            title="Disponível"
            value={brl(summary.availableBalance)}
            subtitle={`Exposição pendente: ${brl(summary.totalExposure)}`}
            icon={BadgeDollarSign}
          />
          <SummaryCard
            title="Apostado na semana"
            value={brl(summary.totalWeekly)}
            subtitle="Somando todas as contas filtradas"
            icon={Building2}
          />
          <SummaryCard
            title="Falta p/ meta Bet365"
            value={brl(summary.bet365Remaining)}
            subtitle={`Atual: ${brl(summary.totalBet365Weekly)} / ${brl(WEEKLY_TARGET)}`}
            icon={AlertTriangle}
          />
        </div>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle>Nova conta</CardTitle>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={handleCreate}
              className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5"
            >
              <select
                value={bookmakerId}
                onChange={(e) => setBookmakerId(e.target.value)}
                className="h-10 rounded-md border bg-background px-3"
                disabled={!canCreateBookmakerAccount.allowed || addAccount.isPending}
              >
                <option value="">Casa</option>
                {bookmakers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <Input
                placeholder="Nome da conta"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                disabled={!canCreateBookmakerAccount.allowed || addAccount.isPending}
              />

              <Input
                type="number"
                placeholder="Saldo inicial"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                disabled={!canCreateBookmakerAccount.allowed || addAccount.isPending}
              />

              <Input
                placeholder="Observações"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={!canCreateBookmakerAccount.allowed || addAccount.isPending}
              />

              <Button
                type="submit"
                className="gap-2"
                disabled={!canCreateBookmakerAccount.allowed || addAccount.isPending}
              >
                <Plus className="h-4 w-4" />
                {addAccount.isPending ? 'Adicionando...' : 'Adicionar conta'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle>Filtro e busca</CardTitle>
          </CardHeader>

          <CardContent>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Buscar por conta, casa ou observação"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <div className="relative">
                <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <select
                  value={filterBookmaker}
                  onChange={(e) => setFilterBookmaker(e.target.value)}
                  className="h-10 w-full rounded-md border bg-background pl-9 pr-3"
                >
                  <option value="">Todas as casas</option>
                  {bookmakers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery('');
                  setFilterBookmaker('');
                }}
              >
                Limpar filtros
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-5">
          {stats.length === 0 ? (
            <Card className="rounded-2xl shadow-sm">
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                Nenhuma conta encontrada com os filtros atuais.
              </CardContent>
            </Card>
          ) : (
            stats.map((group) => (
              <Card key={group.bookmaker.id} className="overflow-hidden rounded-2xl shadow-sm">
                <CardHeader className="border-b bg-muted/30">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-xl">{group.bookmaker.name}</CardTitle>
                      <div className="text-sm text-muted-foreground">
                        {group.accounts.length} conta(s) • Saldo total {brl(group.totalBalance)} •
                        Exposição {brl(group.totalExposure)} • Semana {brl(group.totalWeekly)}
                      </div>
                    </div>

                    {isBet365(group.bookmaker.name) ? (
                      <div className="w-full max-w-sm space-y-2">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Meta semanal Bet365</span>
                          <span>
                            {group.percent.toFixed(1)}% • {brl(group.totalWeekly)} / {brl(WEEKLY_TARGET)}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full ${getProgressClass(group.totalWeekly)}`}
                            style={{ width: `${group.percent}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid gap-4">
                    {group.accounts.map((a) => {
                      const lowBalance = a.realBalance <= 0;
                      const highExposure = a.exposure > a.realBalance && a.realBalance > 0;

                      return (
                        <div
                          key={a.id}
                          className="rounded-2xl border bg-background p-4 transition-all hover:shadow-sm"
                        >
                          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                            <div className="min-w-0 flex-1 space-y-3">
                              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                                <div className="min-w-0">
                                  <div className="truncate text-base font-semibold">{a.account_name}</div>
                                  <div className="text-sm text-muted-foreground">
                                    {a.notes?.trim() ? a.notes : 'Sem observações'}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {lowBalance ? (
                                    <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700">
                                      Saldo baixo
                                    </span>
                                  ) : null}

                                  {highExposure ? (
                                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
                                      Exposição alta
                                    </span>
                                  ) : null}

                                  {isBet365(group.bookmaker.name) && a.weekly >= WEEKLY_TARGET ? (
                                    <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">
                                      Meta batida
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                                <div className="rounded-xl border bg-muted/20 p-3">
                                  <div className="text-xs text-muted-foreground">Saldo real</div>
                                  <div className="mt-1 text-lg font-bold">{brl(a.realBalance)}</div>
                                </div>

                                <div className="rounded-xl border bg-muted/20 p-3">
                                  <div className="text-xs text-muted-foreground">Saldo base</div>
                                  <div className="mt-1 text-lg font-bold">{brl(toNumber(a.balance))}</div>
                                </div>

                                <div className="rounded-xl border bg-muted/20 p-3">
                                  <div className="text-xs text-muted-foreground">Exposição pendente</div>
                                  <div className="mt-1 text-lg font-bold">{brl(a.exposure)}</div>
                                </div>

                                <div className="rounded-xl border bg-muted/20 p-3">
                                  <div className="text-xs text-muted-foreground">Apostado semana</div>
                                  <div className="mt-1 text-lg font-bold">{brl(a.weekly)}</div>
                                </div>

                                <div className="rounded-xl border bg-muted/20 p-3">
                                  <div className="text-xs text-muted-foreground">Falta p/ meta</div>
                                  <div className="mt-1 text-lg font-bold">{brl(a.remaining)}</div>
                                </div>
                              </div>

                              {isBet365(group.bookmaker.name) ? (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span>Progresso da meta semanal</span>
                                    <span>
                                      {a.percent.toFixed(1)}% • {brl(a.weekly)} / {brl(WEEKLY_TARGET)}
                                    </span>
                                  </div>

                                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                                    <div
                                      className={`h-full ${getProgressClass(a.weekly)}`}
                                      style={{ width: `${a.percent}%` }}
                                    />
                                  </div>
                                </div>
                              ) : null}
                            </div>

                            <div className="flex flex-row gap-2 xl:min-w-[180px] xl:flex-col">
                              <Button
                                type="button"
                                className="gap-2"
                                onClick={() => openAdjustModal(a)}
                              >
                                <Wallet className="h-4 w-4" />
                                Ajustar saldo
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                className="gap-2"
                                onClick={() => openEditModal(a)}
                              >
                                <Pencil className="h-4 w-4" />
                                Editar
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                className="gap-2"
                                onClick={() => handleDeleteAccount(a)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Excluir
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Ajustar saldo</DialogTitle>
            </DialogHeader>

            {selectedAccount ? (
              <div className="space-y-4">
                <div className="rounded-xl border bg-muted/30 p-4">
                  <div className="text-sm font-semibold">{selectedAccount.account_name}</div>
                  <div className="text-xs text-muted-foreground">{selectedAccount.bookmakerName}</div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border bg-background p-3">
                      <div className="text-xs text-muted-foreground">Saldo base</div>
                      <div className="text-base font-bold">{brl(toNumber(selectedAccount.balance))}</div>
                    </div>

                    <div className="rounded-lg border bg-background p-3">
                      <div className="text-xs text-muted-foreground">Saldo real</div>
                      <div className="text-base font-bold">{brl(selectedAccount.realBalance)}</div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3">
                  <div>
                    <label className="text-sm font-medium">Tipo de ajuste</label>
                    <select
                      value={adjustType}
                      onChange={(e) => setAdjustType(e.target.value as 'add' | 'subtract' | 'set')}
                      className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                    >
                      <option value="add">Somar valor</option>
                      <option value="subtract">Subtrair valor</option>
                      <option value="set">Definir saldo base</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-sm font-medium">
                      {adjustType === 'set' ? 'Novo saldo base' : 'Valor do ajuste'}
                    </label>
                    <Input
                      type="number"
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      placeholder={adjustType === 'set' ? 'Ex: 1500' : 'Ex: 100'}
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Observação</label>
                    <Input
                      value={adjustNotes}
                      onChange={(e) => setAdjustNotes(e.target.value)}
                      placeholder="Opcional"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="button" onClick={handleAdjustBalance} disabled={addMovement.isPending}>
                    {addMovement.isPending ? 'Salvando...' : 'Salvar ajuste'}
                  </Button>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>

        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Editar conta</DialogTitle>
            </DialogHeader>

            {selectedAccount ? (
              <div className="space-y-4">
                <div className="grid gap-3">
                  <div>
                    <label className="text-sm font-medium">Casa</label>
                    <select
                      value={editBookmakerId}
                      onChange={(e) => setEditBookmakerId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                    >
                      <option value="">Selecione</option>
                      {bookmakers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-sm font-medium">Nome da conta</label>
                    <Input
                      value={editAccountName}
                      onChange={(e) => setEditAccountName(e.target.value)}
                      placeholder="Nome da conta"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Saldo base</label>
                    <Input
                      type="number"
                      value={editBalance}
                      onChange={(e) => setEditBalance(e.target.value)}
                      placeholder="Saldo base"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Observações</label>
                    <Input
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Observações"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="button" onClick={handleEditAccount} disabled={updateAccount.isPending}>
                    {updateAccount.isPending ? 'Salvando...' : 'Salvar alterações'}
                  </Button>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}