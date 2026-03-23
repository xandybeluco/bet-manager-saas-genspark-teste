import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type CreatePortalSessionResult = {
  url: string;
};

type PortalFunctionResponse = {
  ok?: boolean;
  url?: string;
  error?: string;
  message?: string;
  code?: string;
};

async function createPortalSessionRequest(): Promise<CreatePortalSessionResult> {
  const returnUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/plans?portal=return` : undefined;

  const { data, error } = await supabase.functions.invoke<PortalFunctionResponse>(
    'create-customer-portal',
    {
      body: {
        returnUrl,
      },
    },
  );

  if (error) {
    throw new Error(error.message || 'Erro ao abrir portal da assinatura.');
  }

  if (!data) {
    throw new Error('A função não retornou dados.');
  }

  if (data.error) {
    throw new Error(data.message || data.error);
  }

  if (!data.url || typeof data.url !== 'string') {
    throw new Error('A função não retornou a URL do portal.');
  }

  return {
    url: data.url,
  };
}

export function useCreatePortalSession() {
  return useMutation<CreatePortalSessionResult, Error, void>({
    mutationFn: createPortalSessionRequest,
  });
}