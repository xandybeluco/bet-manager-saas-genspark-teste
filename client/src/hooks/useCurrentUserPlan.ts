import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

export type CurrentUserPlan = {
  plan_code: string;
  plan_name: string;
  subscription_status: string;
  max_operations_per_month: number | null;
  max_bets_per_month: number | null;
  max_bets_per_operation?: number | null;
  max_bookmakers: number | null;
  max_bookmaker_accounts: number | null;
  reports_enabled: boolean;
  advanced_reports_enabled: boolean;
  export_enabled: boolean;
  multi_launch?: boolean;
};

async function fetchCurrentUserPlan(): Promise<CurrentUserPlan | null> {
  const { data, error } = await supabase.rpc('get_my_active_plan');

  if (error) throw error;
  if (!data) return null;

  const raw: CurrentUserPlan | null = Array.isArray(data)
    ? ((data[0] as CurrentUserPlan) ?? null)
    : (data as CurrentUserPlan);

  if (!raw) return null;

  // Deriva multi_launch do plan_code caso o banco não retorne o campo
  // (a função SQL get_my_active_plan pode não ter esta coluna)
  const isPro = String(raw.plan_code ?? '').toLowerCase() === 'pro';
  return {
    ...raw,
    multi_launch: typeof raw.multi_launch === 'boolean' ? raw.multi_launch : isPro,
    // Garante que advanced_reports_enabled e export_enabled são booleanos
    advanced_reports_enabled: Boolean(raw.advanced_reports_enabled ?? isPro),
    export_enabled: Boolean(raw.export_enabled ?? isPro),
  };
}

export function useCurrentUserPlan() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['current-user-plan', user?.id ?? 'anonymous'],
    queryFn: fetchCurrentUserPlan,
    enabled: !!user,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}