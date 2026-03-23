import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { calculateBookmakerRealBalance } from '@/lib/balance';
import { getBetExposure, isFreebetExtraction, toNumber } from '@/lib/calculations';
import { usePlanGuard } from '@/hooks/usePlanGuard';
import {
  useAddBookmaker,
  useAddMovement,
  useBets,
  useBookmakers,
  useDeleteBookmaker,
  useMovements,
} from '@/hooks/useBetData';

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v || 0);

function getHealthStatus(realBalance: number, availableBalance: number) {
  if (realBalance < 0 || availableBalance < 0) {
    return {
      label: 'Negativo',
      className: 'bg-red-100 text-red-700 border-red-200',
    };
  }

  if (availableBalance <= 50) {
    return {
      label: 'Apertado',
      className: 'bg-amber-100 text-amber-700 border-amber-200',
    };
  }

  return {
    label: 'Saudável',
    className: 'bg-green-100 text-green-700 border-green-200',
  };
}

type SelectedBookmaker = {
  id: string;
  name: string;
  currentAvailableBalance: number;
};

export default function Bookmakers() {
  const { data: bookmakers = [] } = useBookmakers();
  const { data: bets = [] } = useBets();
  const { data: movements = [] } = useMovements();

  const { canCreateBookmaker, saas } = usePlanGuard({
    bookmakerCount: bookmakers.length,
  });

  const addBookmaker = useAddBookmaker();
  const addMovement = useAddMovement();
  const deleteBookmaker = useDeleteBookmaker();

  const [name, setName] = useState('');
  const [selectedBookmaker, setSelectedBookmaker] = useState<SelectedBookmaker | null>(null);
  const [adjustBalanceValue, setAdjustBalanceValue] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  const stats = useMemo(
    () =>
      bookmakers.map((bookmaker) => {
        const relatedBets = bets.filter(
          (bet) => bet.bookmaker_id === bookmaker.id || bet.bookmaker_name === bookmaker.name,
        );

        const relatedMovements = movements.filter(
          (mv) => mv.bookmaker_id === bookmaker.id || mv.bookmaker_name === bookmaker.name,
        );

        const profit = relatedBets.reduce((sum, bet) => sum + bet.net_profit, 0);

        const moved = relatedMovements.reduce((sum, mv) => {
          return sum + (mv.type === 'withdraw' ? -mv.amount : mv.amount);
        }, 0);

        const pendingExposure = relatedBets.reduce((sum, bet) => {
          if (bet.result === 'pending' && !isFreebetExtraction(bet.operation_type)) {
            return sum + getBetExposure({
              stake: bet.stake,
              odds: bet.odds,
              operationType: bet.operation_type,
              isExchange: bet.is_exchange,
              exchangeSide: bet.exchange_side,
              liability: bet.liability,
            });
          }
          return sum;
        }, 0);

        const settledProfit = relatedBets.reduce((sum, bet) => {
          if (bet.result === 'pending') return sum;
          return sum + bet.net_profit;
        }, 0);

        const baseBalance = toNumber(bookmaker.balance);
        const realBalance = Number((baseBalance + moved + settledProfit).toFixed(2));
        const availableBalance = calculateBookmakerRealBalance(bookmaker, bets, movements);
        const health = getHealthStatus(realBalance, availableBalance);

        return {
          ...bookmaker,
          operations: relatedBets.length,
          profit,
          moved,
          pendingExposure: Number(pendingExposure.toFixed(2)),
          realBalance,
          availableBalance,
          health,
        };
      }),
    [bookmakers, bets, movements],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      toast.error('Informe o nome da casa.');
      return;
    }

    const alreadyExists = bookmakers.some(
      (item) => item.name.trim().toLowerCase() === trimmedName.toLowerCase(),
    );

    if (alreadyExists) {
      toast.error('Já existe uma casa com esse nome.');
      return;
    }

    if (!canCreateBookmaker.allowed) {
      toast.error(canCreateBookmaker.reason || 'Limite do plano atingido.');
      return;
    }

    try {
      await addBookmaker.mutateAsync({
        name: trimmedName,
      });

      setName('');
      toast.success('Casa adicionada.');
    } catch (error: any) {
      toast.error(error.message || 'Erro ao adicionar casa.');
    }
  };

  const openAdjustModal = (item: {
    id: string;
    name: string;
    availableBalance: number;
  }) => {
    setSelectedBookmaker({
      id: item.id,
      name: item.name,
      currentAvailableBalance: item.availableBalance,
    });
    setAdjustBalanceValue(String(item.availableBalance));
    setAdjustReason('');
  };

  const closeAdjustModal = () => {
    setSelectedBookmaker(null);
    setAdjustBalanceValue('');
    setAdjustReason('');
  };

  const handleAdjustBalance = async () => {
    if (!selectedBookmaker) return;

    const targetBalance = Number(String(adjustBalanceValue || 0).replace(',', '.'));

    if (!Number.isFinite(targetBalance)) {
      toast.error('Informe um saldo válido.');
      return;
    }

    const diff = targetBalance - selectedBookmaker.currentAvailableBalance;

    if (diff === 0) {
      toast.error('Nenhum ajuste para salvar.');
      return;
    }

    try {
      await addMovement.mutateAsync({
        movement_date: new Date().toISOString().slice(0, 10),
        bookmaker_id: selectedBookmaker.id,
        bookmaker_name: selectedBookmaker.name,
        type: diff > 0 ? 'deposit' : 'withdraw',
        amount: Math.abs(diff),
        notes: adjustReason?.trim()
          ? `Ajuste manual de saldo: ${adjustReason.trim()}`
          : 'Ajuste manual de saldo',
      });

      toast.success('Saldo ajustado com sucesso.');
      closeAdjustModal();
    } catch (error: any) {
      toast.error(error.message || 'Erro ao ajustar saldo.');
    }
  };

  const adjustDiff = selectedBookmaker
    ? Number(String(adjustBalanceValue || 0).replace(',', '.')) -
      selectedBookmaker.currentAvailableBalance
    : 0;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Casas de aposta</h1>
          <p className="mt-1 text-muted-foreground">
            Cadastre suas casas e acompanhe o desempenho financeiro real de cada uma.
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
              <span className="font-medium">Casas cadastradas:</span> {bookmakers.length}
              {saas.limits.maxBookmakers != null
                ? ` / ${saas.limits.maxBookmakers}`
                : ' / ilimitado'}
            </div>

            {!canCreateBookmaker.allowed && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                {canCreateBookmaker.reason}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Nova casa</CardTitle>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Input
                placeholder="Nome da casa"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canCreateBookmaker.allowed || addBookmaker.isPending}
              />

              <div className="md:col-span-3">
                <Button
                  type="submit"
                  disabled={!canCreateBookmaker.allowed || addBookmaker.isPending}
                >
                  {addBookmaker.isPending ? 'Adicionando...' : 'Adicionar'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resumo por casa</CardTitle>
          </CardHeader>

          <CardContent>
            {stats.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                Nenhuma casa cadastrada.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="px-2 py-3 text-left">Casa</th>
                      <th className="px-2 py-3 text-center">Status</th>
                      <th className="px-2 py-3 text-right">Saldo base</th>
                      <th className="px-2 py-3 text-right">Saldo após resultado</th>
                      <th className="px-2 py-3 text-right">Disponível</th>
                      <th className="px-2 py-3 text-right">Em aberto</th>
                      <th className="px-2 py-3 text-right">Movimentações</th>
                      <th className="px-2 py-3 text-right">Lucro</th>
                      <th className="px-2 py-3 text-right">Apostas</th>
                      <th className="px-2 py-3 text-right">Ações</th>
                    </tr>
                  </thead>

                  <tbody>
                    {stats.map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0 hover:bg-muted/40">
                        <td className="px-2 py-3 font-medium">{item.name}</td>

                        <td className="px-2 py-3 text-center">
                          <Badge variant="outline" className={item.health.className}>
                            {item.health.label}
                          </Badge>
                        </td>

                        <td className="px-2 py-3 text-right">{brl(toNumber(item.balance, 0))}</td>

                        <td
                          className={`px-2 py-3 text-right font-semibold ${
                            item.realBalance >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {brl(item.realBalance)}
                        </td>

                        <td
                          className={`px-2 py-3 text-right font-semibold ${
                            item.availableBalance >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {brl(item.availableBalance)}
                        </td>

                        <td className="px-2 py-3 text-right font-medium text-amber-600">
                          {brl(item.pendingExposure)}
                        </td>

                        <td
                          className={`px-2 py-3 text-right ${
                            item.moved >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {brl(item.moved)}
                        </td>

                        <td
                          className={`px-2 py-3 text-right font-semibold ${
                            item.profit >= 0 ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {brl(item.profit)}
                        </td>

                        <td className="px-2 py-3 text-right">{item.operations}</td>

                        <td className="px-2 py-3">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                openAdjustModal({
                                  id: item.id,
                                  name: item.name,
                                  availableBalance: item.availableBalance,
                                })
                              }
                            >
                              Ajustar saldo
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!confirm(`Excluir ${item.name}?`)) return;

                                try {
                                  await deleteBookmaker.mutateAsync(item.id);
                                  toast.success('Casa excluída.');
                                } catch (error: any) {
                                  toast.error(error.message || 'Erro ao excluir casa.');
                                }
                              }}
                            >
                              Excluir
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={!!selectedBookmaker} onOpenChange={(open) => !open && closeAdjustModal()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Ajustar saldo da casa</DialogTitle>
            </DialogHeader>

            {selectedBookmaker && (
              <div className="space-y-4">
                <div className="rounded-lg border p-3">
                  <div className="text-sm font-medium">{selectedBookmaker.name}</div>

                  <div className="mt-3 grid grid-cols-1 gap-3">
                    <div>
                      <div className="text-xs text-muted-foreground">Saldo disponível atual</div>
                      <div className="font-semibold">
                        {brl(selectedBookmaker.currentAvailableBalance)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Novo saldo disponível desejado</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={adjustBalanceValue}
                    onChange={(e) => setAdjustBalanceValue(e.target.value)}
                    placeholder="Digite o novo saldo"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Motivo do ajuste</label>
                  <Input
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Ex.: correção manual, transferência, conferência"
                  />
                </div>

                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <div className="text-muted-foreground">Diferença do ajuste</div>
                  <div
                    className={`mt-1 font-semibold ${
                      adjustDiff >= 0 ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {brl(Number.isFinite(adjustDiff) ? adjustDiff : 0)}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={closeAdjustModal}>
                    Cancelar
                  </Button>

                  <Button onClick={handleAdjustBalance} disabled={addMovement.isPending}>
                    {addMovement.isPending ? 'Salvando...' : 'Salvar ajuste'}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}