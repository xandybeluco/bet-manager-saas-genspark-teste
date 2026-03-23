import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useSaveSettings, useSettings } from '@/hooks/useBetData';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

type SettingsForm = {
  exchange_commission: string;
  default_boost_25: string;
  default_boost_30: string;
  default_boost_50: string;
};

const DEFAULT_FORM: SettingsForm = {
  exchange_commission: '4.5',
  default_boost_25: '25',
  default_boost_30: '30',
  default_boost_50: '50',
};

function toNumber(value: string) {
  const normalized = String(value || '').replace(',', '.').trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function validateForm(form: SettingsForm) {
  const exchangeCommission = toNumber(form.exchange_commission);
  const boost25 = toNumber(form.default_boost_25);
  const boost30 = toNumber(form.default_boost_30);
  const boost50 = toNumber(form.default_boost_50);

  if (!Number.isFinite(exchangeCommission) || exchangeCommission < 0 || exchangeCommission > 100) {
    return 'A comissão da bolsa deve estar entre 0 e 100.';
  }

  if (!Number.isFinite(boost25) || boost25 < 0 || boost25 > 1000) {
    return 'O boost padrão 25 deve estar entre 0 e 1000.';
  }

  if (!Number.isFinite(boost30) || boost30 < 0 || boost30 > 1000) {
    return 'O boost padrão 30 deve estar entre 0 e 1000.';
  }

  if (!Number.isFinite(boost50) || boost50 < 0 || boost50 > 1000) {
    return 'O boost padrão 50 deve estar entre 0 e 1000.';
  }

  return null;
}

export default function Settings() {
  const { data: settings } = useSettings();
  const saveSettings = useSaveSettings();
  const [form, setForm] = useState<SettingsForm>(DEFAULT_FORM);

  useEffect(() => {
    if (!settings) return;

    setForm({
      exchange_commission: String(settings.exchange_commission ?? 4.5),
      default_boost_25: String(settings.default_boost_25 ?? 25),
      default_boost_30: String(settings.default_boost_30 ?? 30),
      default_boost_50: String(settings.default_boost_50 ?? 50),
    });
  }, [settings]);

  const validationError = useMemo(() => validateForm(form), [form]);

  const isDirty = useMemo(() => {
    const base = settings
      ? {
          exchange_commission: String(settings.exchange_commission ?? 4.5),
          default_boost_25: String(settings.default_boost_25 ?? 25),
          default_boost_30: String(settings.default_boost_30 ?? 30),
          default_boost_50: String(settings.default_boost_50 ?? 50),
        }
      : DEFAULT_FORM;

    return (
      form.exchange_commission !== base.exchange_commission ||
      form.default_boost_25 !== base.default_boost_25 ||
      form.default_boost_30 !== base.default_boost_30 ||
      form.default_boost_50 !== base.default_boost_50
    );
  }, [form, settings]);

  const handleReset = () => {
    if (!settings) {
      setForm(DEFAULT_FORM);
      return;
    }

    setForm({
      exchange_commission: String(settings.exchange_commission ?? 4.5),
      default_boost_25: String(settings.default_boost_25 ?? 25),
      default_boost_30: String(settings.default_boost_30 ?? 30),
      default_boost_50: String(settings.default_boost_50 ?? 50),
    });
  };

  const handleSave = async () => {
    const errorMessage = validateForm(form);

    if (errorMessage) {
      toast.error(errorMessage);
      return;
    }

    try {
      await saveSettings.mutateAsync({
        exchange_commission: toNumber(form.exchange_commission),
        default_boost_25: toNumber(form.default_boost_25),
        default_boost_30: toNumber(form.default_boost_30),
        default_boost_50: toNumber(form.default_boost_50),
      });

      toast.success('Configurações salvas.');
    } catch (error: any) {
      toast.error(error?.message || 'Erro ao salvar configurações.');
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Configurações</h1>
          <p className="mt-1 text-muted-foreground">
            Defina comissão padrão da bolsa e percentuais padrão de odds aumentadas.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Parâmetros gerais</CardTitle>
            <CardDescription>
              Esses valores alimentam os cálculos automáticos do app e os preenchimentos rápidos da
              tela de operação.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field
                label="Comissão da bolsa (%)"
                hint="Usada em apostas exchange, tanto back quanto lay."
              >
                <Input
                  type="number"
                  step="0.01"
                  value={form.exchange_commission}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      exchange_commission: e.target.value,
                    }))
                  }
                />
              </Field>

              <Field
                label="Boost padrão 25"
                hint="Preset rápido usado quando a operação começa com odd aumentada."
              >
                <Input
                  type="number"
                  value={form.default_boost_25}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      default_boost_25: e.target.value,
                    }))
                  }
                />
              </Field>

              <Field
                label="Boost padrão 30"
                hint="Disponível como opção rápida de preenchimento."
              >
                <Input
                  type="number"
                  value={form.default_boost_30}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      default_boost_30: e.target.value,
                    }))
                  }
                />
              </Field>

              <Field
                label="Boost padrão 50"
                hint="Disponível como preset de boost mais agressivo."
              >
                <Input
                  type="number"
                  value={form.default_boost_50}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      default_boost_50: e.target.value,
                    }))
                  }
                />
              </Field>
            </div>

            {validationError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {validationError}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={handleSave}
                disabled={saveSettings.isPending || !isDirty || Boolean(validationError)}
              >
                {saveSettings.isPending ? 'Salvando...' : 'Salvar configurações'}
              </Button>

              <Button variant="outline" onClick={handleReset} disabled={saveSettings.isPending || !isDirty}>
                Restaurar valores carregados
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Como o cálculo funciona</CardTitle>
            <CardDescription>
              Resumo das regras que o sistema usa para lucro, retorno e exposição.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Green normal:</span> o lucro vem da
              stake multiplicada pelo ganho da odd final.
            </p>
            <p>
              <span className="font-medium text-foreground">Green na bolsa (back):</span> a
              comissão incide sobre o lucro, não sobre o retorno total.
            </p>
            <p>
              <span className="font-medium text-foreground">Lay:</span> a exposição real é a
              responsabilidade, calculada por stake × (odd - 1).
            </p>
            <p>
              <span className="font-medium text-foreground">Red:</span> normalmente perde a stake;
              em lay perde a responsabilidade; em freebet a perda real pode ser zero.
            </p>
            <p>
              <span className="font-medium text-foreground">Cashout:</span> o lucro depende do
              valor recebido no cashout em relação à exposição real da aposta.
            </p>
            <p>
              <span className="font-medium text-foreground">Cancelada:</span> lucro líquido zerado.
            </p>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <div>{label}</div>
      {children}
      {hint ? <div className="text-xs font-normal text-muted-foreground">{hint}</div> : null}
    </label>
  );
}