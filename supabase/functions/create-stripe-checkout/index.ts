import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type CheckoutRequestBody = {
  planCode?: 'pro'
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405)
  }

  try {
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')
    const stripePriceIdPro = Deno.env.get('STRIPE_PRICE_ID_PRO')
    const publicAppUrl = Deno.env.get('PUBLIC_APP_URL')
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!stripeSecretKey) {
      return json({ error: 'Stripe secret key not configured.' }, 500)
    }

    if (!stripePriceIdPro) {
      return json({ error: 'Stripe price id not configured.' }, 500)
    }

    if (!publicAppUrl) {
      return json({ error: 'Public app URL not configured.' }, 500)
    }

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return json({ error: 'Supabase environment not configured.' }, 500)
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
      return json(
        {
          error: 'Invalid JWT.',
          details: userError?.message ?? null,
        },
        401,
      )
    }

    const body = ((await req.json().catch(() => ({}))) ?? {}) as CheckoutRequestBody
    const planCode = body.planCode ?? 'pro'

    if (planCode !== 'pro') {
      return json({ error: 'Unsupported plan.' }, 400)
    }

    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: '2024-06-20',
      httpClient: Stripe.createFetchHttpClient(),
    })

    const { data: currentSub, error: currentSubError } = await adminClient
      .from('subscriptions')
      .select(
        'provider_customer_id, provider_subscription_id, status, cancel_at_period_end, current_period_ends_at',
      )
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (currentSubError) {
      return json({ error: 'Failed to load current subscription.' }, 500)
    }

    const activeLikeStatuses = new Set(['trial', 'active', 'past_due'])
    const hasManagedSubscription =
      !!currentSub?.provider_subscription_id &&
      !!currentSub?.status &&
      activeLikeStatuses.has(currentSub.status) &&
      !currentSub.cancel_at_period_end

    if (hasManagedSubscription) {
      return json(
        {
          error: 'Subscription already active.',
          code: 'ALREADY_SUBSCRIBED',
          message: 'Você já possui uma assinatura Pro ativa ou pendente de regularização.',
        },
        409,
      )
    }

    let customerId = currentSub?.provider_customer_id ?? null

    if (!customerId && user.email) {
      const existingCustomers = await stripe.customers.list({
        email: user.email,
        limit: 1,
      })
      customerId = existingCustomers.data[0]?.id ?? null
    }

    const origin = publicAppUrl.replace(/\/+$/, '')
    const successUrl = `${origin}/plans?checkout=success&session_id={CHECKOUT_SESSION_ID}`
    const cancelUrl = `${origin}/plans?checkout=cancelled`

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      client_reference_id: user.id,
      line_items: [
        {
          price: stripePriceIdPro,
          quantity: 1,
        },
      ],
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer: customerId ?? undefined,
      customer_email: customerId ? undefined : user.email ?? undefined,
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      metadata: {
        user_id: user.id,
        plan_code: 'pro',
        billing_cycle: 'monthly',
      },
      subscription_data: {
        metadata: {
          user_id: user.id,
          plan_code: 'pro',
          billing_cycle: 'monthly',
        },
      },
    })

    return json({
      ok: true,
      url: session.url,
      sessionId: session.id,
    })
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unexpected error creating checkout session.',
      },
      500,
    )
  }
})
