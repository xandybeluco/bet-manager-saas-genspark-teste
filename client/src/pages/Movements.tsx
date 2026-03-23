import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  useAddMovement,
  useBookmakerAccounts,
  useBookmakers,
  useDeleteMovement,
  useMovements,
} from '@/hooks/useBetData';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

const today = new Date().toISOString().slice(0, 10);

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

function getMovementTypeLabel(type: string) {
  switch (type) {
    case 'deposit':
      return 'Depósito';
    case 'withdraw':
      return 'Saque';
    case 'bonus':
      return 'Bônus';
    case 'adjustment':
      return 'Ajuste';
    default:
      return type || '—';
  }
}

function getMovementTone(type: string) {
  return type === 'withdraw' ? 'text-red-600' : 'text-green-600';
}

export default function Movements() {
  const { data: bookmakers = [] } = useBookmakers();
  const { data: bookmakerAccounts = [] } = useBookmakerAccounts();
  const { data: movements = [] } = useMovements();
  const addMovement = useAddMovement();
  const deleteMovement = useDeleteMovement();

  const [form, setForm] = useState({
    movement_date: today,
    bookmaker_id: '',
    bookmaker_account_id: '',
    type: 'deposit',
    amount: '',
    notes: '',
  });

  const accountsForSelectedBookmaker = useMemo(() => {
    if (!form.bookmaker_id) return [];
    return bookmakerAccounts.filter((item) => item.bookmaker_id === form.bookmaker_id);
  }, [bookmakerAccounts, form.bookmaker_id]);

  const summary = useMemo(() => {
    const deposits = movements
      .filter((item) => item.type !== 'withdraw')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const withdrawals = movements
      .filter((item) => item.type === 'withdraw')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      deposits,
      withdrawals,
      net: deposits - withdrawals,
    };
  }, [movements]);

  const getAccountLabel = (bookmakerId?: string | null, bookmakerAccountId?: string | null) => {
    if (!bookmakerAccountId) return '—';

    const account = bookmakerAccounts.find((item) => item.id === bookmakerAccountId);
    const bookmaker = bookmakers.find((item) => item.id === bookmakerId);

    if (!account) return '—';
    if (!bookmaker) return account.account_name;

    return `${bookmaker.name} #${account.account_name}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const amount = Number(String(form.amount).replace(',', '.'));

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Informe um valor válido maior que zero.');
      return;
    }

    const bookmaker = bookmakers.find((item) => item.id === form.bookmaker_id);

    try {
      await addMovement.mutateAsync({
        movement_date: form.movement_date,
        bookmaker_id: form.bookmaker_id || null,
        bookmaker_name: bookmaker?.name || null,
        bookmaker_account_id: form.bookmaker_account_id || null,
        type: form.type as any,
        amount,
        notes: form.notes.trim() || null,
      });

      setForm({
        movement_date: today,
        bookmaker_id: '',
        bookmaker_account_id: '',
        type: 'deposit',
        amount: '',
        notes: '',
      });

      toast.success('Movimentação salva.');
    } catch (error: any) {
      toast.error(error.message || 'Erro ao salvar movimentação.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Movimentações</h1>
          <p className="mt-1 text-muted-foreground">
            Registre depósitos, saques, bônus e ajustes para manter o caixa consistente.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard title="Entradas" value={brl(summary.deposits)} positive />
          <StatCard title="Saídas" value={brl(summary.withdrawals)} positive={false} />
          <StatCard title="Saldo líquido" value={brl(summary.net)} positive={summary.net >= 0} />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Nova movimentação</CardTitle>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Field label="Data">
                  <Input
                    type="date"
                    value={form.movement_date}
                    onChange={(e) => setForm({ ...form, movement_date: e.target.value })}
                  />
                </Field>

                <Field label="Casa">
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3"
                    value={form.bookmaker_id}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        bookmaker_id: e.target.value,
                        bookmaker_account_id: '',
                      })
                    }
                  >
                    <option value="">Geral</option>
                    {bookmakers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Conta da casa">
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3"
                    value={form.bookmaker_account_id}
                    onChange={(e) => setForm({ ...form, bookmaker_account_id: e.target.value })}
                    disabled={!form.bookmaker_id}
                  >
                    <option value="">
                      {!form.bookmaker_id
                        ? 'Selecione a casa primeiro'
                        : accountsForSelectedBookmaker.length > 0
                          ? 'Sem conta específica'
                          : 'Nenhuma conta cadastrada'}
                    </option>

                    {accountsForSelectedBookmaker.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.account_name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Tipo">
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    <option value="deposit">Depósito</option>
                    <option value="withdraw">Saque</option>
                    <option value="bonus">Bônus</option>
                    <option value="adjustment">Ajuste</option>
                  </select>
                </Field>

                <Field label="Valor">
                  <Input
                    type="number"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="0,00"
                  />
                </Field>

                <Field label="Observação">
                  <Input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Opcional"
                  />
                </Field>

                <Button type="submit" disabled={addMovement.isPending}>
                  {addMovement.isPending ? 'Salvando...' : 'Salvar'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Histórico</CardTitle>
            </CardHeader>

            <CardContent>
              {movements.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground">
                  Nenhuma movimentação registrada.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="px-2 py-3 text-left">Data</th>
                        <th className="px-2 py-3 text-left">Casa</th>
                        <th className="px-2 py-3 text-left">Conta</th>
                        <th className="px-2 py-3 text-left">Tipo</th>
                        <th className="px-2 py-3 text-left">Obs.</th>
                        <th className="px-2 py-3 text-right">Valor</th>
                        <th className="px-2 py-3 text-right">Ação</th>
                      </tr>
                    </thead>

                    <tbody>
                      {movements.map((item) => (
                        <tr key={item.id} className="border-b last:border-b-0">
                          <td className="px-2 py-3">
                            {new Date(item.movement_date).toLocaleDateString('pt-BR')}
                          </td>

                          <td className="px-2 py-3">{item.bookmaker_name || 'Geral'}</td>

                          <td className="px-2 py-3">
                            {getAccountLabel(item.bookmaker_id, item.bookmaker_account_id)}
                          </td>

                          <td className="px-2 py-3">{getMovementTypeLabel(item.type)}</td>

                          <td className="px-2 py-3">{item.notes || '—'}</td>

                          <td className={`px-2 py-3 text-right font-semibold ${getMovementTone(item.type)}`}>
                            {brl(item.amount)}
                          </td>

                          <td className="px-2 py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!confirm('Excluir movimentação?')) return;

                                try {
                                  await deleteMovement.mutateAsync(item.id);
                                  toast.success('Movimentação excluída.');
                                } catch (error: any) {
                                  toast.error(error.message || 'Erro ao excluir.');
                                }
                              }}
                            >
                              Excluir
                            </Button>
                          </td>
                        </tr>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <div>{label}</div>
      {children}
    </label>
  );
}

function StatCard({
  title,
  value,
  positive,
}: {
  title: string;
  value: string;
  positive: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>

      <CardContent>
        <div className={`text-2xl font-bold ${positive ? 'text-green-600' : 'text-red-600'}`}>
          {value}
        </div>
      </CardContent>
    </Card>
  );
}