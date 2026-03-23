import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSettings } from '@/hooks/useBetData';
import { useCurrentUserPlan } from '@/hooks/useCurrentUserPlan';

export function useAppBootstrap() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const settingsQuery = useSettings();
  const planQuery = useCurrentUserPlan();

  const isBootstrapping =
    authLoading ||
    (isAuthenticated && (settingsQuery.isLoading || planQuery.isLoading));

  const hasError = Boolean(settingsQuery.error || planQuery.error);

  const error =
    settingsQuery.error ||
    planQuery.error ||
    null;

  return useMemo(
    () => ({
      user,
      isAuthenticated,
      isBootstrapping,
      hasError,
      error,
      settings: settingsQuery.data ?? null,
      plan: planQuery.data ?? null,
      refetchAll: async () => {
        await Promise.all([
          settingsQuery.refetch(),
          planQuery.refetch(),
        ]);
      },
    }),
    [
      user,
      isAuthenticated,
      isBootstrapping,
      hasError,
      error,
      settingsQuery.data,
      settingsQuery.refetch,
      planQuery.data,
      planQuery.refetch,
    ],
  );
}