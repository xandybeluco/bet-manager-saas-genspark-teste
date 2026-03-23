import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type CheckoutPlanCode = 'pro';

export type CreateCheckoutInput = {
  planCode: CheckoutPlanCode;
};

export type CreateCheckoutResult = {
  url: string;
};

type CreateCheckoutErrorResponse = {
  error?: string;
  code?: string | number;
  message?: string;
};

async function createCheckoutRequest(
  input: CreateCheckoutInput,
): Promise<CreateCheckoutResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl) {
    throw new Error('VITE_SUPABASE_URL não configurada.');
  }

  if (!supabaseAnonKey) {
    throw new Error('VITE_SUPABASE_ANON_KEY não configurada.');
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  if (!session?.access_token) {
    throw new Error('Usuário não autenticado.');
  }

  const response = await fetch(
    `${supabaseUrl}/functions/v1/create-stripe-checkout`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        planCode: input.planCode,
      }),
    },
  );

  const payload: CreateCheckoutResult | CreateCheckoutErrorResponse | null =
    await response.json().catch(() => null);

  if (!response.ok) {
    const errorPayload = payload as CreateCheckoutErrorResponse | null;

    throw new Error(
      errorPayload?.error ||
        errorPayload?.message ||
        'Erro ao criar sessão de checkout.',
    );
  }

  if (!payload || typeof (payload as CreateCheckoutResult).url !== 'string') {
    throw new Error('A função não retornou a URL do checkout.');
  }

  return {
    url: (payload as CreateCheckoutResult).url,
  };
}

export function useCreateCheckout() {
  return useMutation<CreateCheckoutResult, Error, CreateCheckoutInput>({
    mutationFn: createCheckoutRequest,
    onSuccess: (data) => {
      window.location.href = data.url;
    },
  });
}