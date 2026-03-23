import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type PortalRequestBody = {
  returnUrl?: string
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function normalizeReturnUrl(returnUrl: string | undefined, publicAppUrl: string) {
  const base = publicAppUrl.replace(/\/+$/, '')

  if (!returnUrl) {
    return `${base}/plans`
  }

  try {
    const requested = new URL(returnUrl)
    const allowedBase = new URL(base)

    if (requested.origin !== allowedBase.origin) {
      return `${base}/plans`
    }

    return requested.toString()
  } catch {
    return `${base}/plans`
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405)
  }

  try {
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')
    const publicAppUrl = Deno.env.get('PUBLIC_APP_URL')
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!stripeSecretKey) {
      return json({ error: 'Missing STRIPE_SECRET_KEY' }, 500)
    }

    if (!publicAppUrl) {
      return json({ error: 'Missing PUBLIC_APP_URL' }, 500)
    }

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return json({ error: 'Missing Supabase env' }, 500)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ error: 'Missing Authorization header.' }, 401)
    }

    const token = authHeader.replace('Bearer ', '')
    const authClient = createClient(supabaseUrl, supabaseAnonKey)
    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const {
      data: { user },
      error: userError,
    } = await authClient.auth.getUser(token)

    if (userError || !user) {
      return json({ error: 'Invalid JWT.' }, 401)
    }

    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: '2024-06-20',
      httpClient: Stripe.createFetchHttpClient(),
    })

    const requestBody = ((await req.json().catch(() => ({}))) ?? {}) as PortalRequestBody
    const returnUrl = normalizeReturnUrl(requestBody.returnUrl, publicAppUrl)

    const { data: sub, error: subError } = await adminClient
      .from('subscriptions')
      .select(
        'provider_customer_id, provider_subscription_id, status, cancel_at_period_end, current_period_ends_at',
      )
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (subError) {
      return json({ error: 'Failed to load subscription.' }, 500)
    }

    let customerId = sub?.provider_customer_id ?? null

    if (!customerId && user.email) {
      const customers = await stripe.customers.list({
        email: user.email,
        limit: 1,
      })
      customerId = customers.data[0]?.id ?? null
    }

    if (!customerId) {
      return json(
        {
          error: 'No Stripe customer found.',
          code: 'NO_CUSTOMER',
          message: 'Nenhum cliente Stripe foi encontrado para este usuário.',
        },
        404,
      )
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    })

    return json({
      url: session.url,
    })
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unexpected portal error.',
      },
      500,
    )
  }
})
