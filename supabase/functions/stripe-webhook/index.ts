import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8'

const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY')
const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const pricePro = Deno.env.get('STRIPE_PRICE_ID_PRO')

if (!stripeSecretKey) throw new Error('Missing STRIPE_SECRET_KEY')
if (!webhookSecret) throw new Error('Missing STRIPE_WEBHOOK_SECRET')
if (!supabaseUrl) throw new Error('Missing SUPABASE_URL')
if (!serviceRoleKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY')
if (!pricePro) throw new Error('Missing STRIPE_PRICE_ID_PRO')

const stripe = new Stripe(stripeSecretKey, {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
})

const supabase = createClient(supabaseUrl, serviceRoleKey)

type AppSubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'cancelled'
  | 'expired'

type UpsertSubscriptionInput = {
  userId: string
  planCode: 'pro' | 'free'
  status: AppSubscriptionStatus
  customerId: string | null
  subscriptionId: string
  currentPeriodStartsAt: string | null
  currentPeriodEndsAt: string | null
  cancelAtPeriodEnd: boolean
  cancelledAt: string | null
  billingCycle: 'monthly' | 'yearly'
}

function toIsoFromUnix(value?: number | null) {
  return typeof value === 'number'
    ? new Date(value * 1000).toISOString()
    : null
}

function mapStatus(status: Stripe.Subscription.Status): AppSubscriptionStatus {
  switch (status) {
    case 'trialing':
      return 'trial'
    case 'active':
      return 'active'
    case 'past_due':
    case 'unpaid':
      return 'past_due'
    case 'canceled':
      return 'cancelled'
    case 'incomplete':
    case 'incomplete_expired':
    case 'paused':
      return 'expired'
    default:
      return 'expired'
  }
}

function planCodeFromPriceId(priceId?: string | null): 'pro' | 'free' {
  return priceId === pricePro ? 'pro' : 'free'
}

function billingCycleFromPrice(price?: Stripe.Price | null): 'monthly' | 'yearly' {
  const interval = price?.recurring?.interval ?? 'month'
  return interval === 'year' ? 'yearly' : 'monthly'
}

async function getPlanIdByCode(planCode: 'pro' | 'free') {
  const { data, error } = await supabase
    .from('plans')
    .select('id')
    .eq('code', planCode)
    .maybeSingle()

  if (error) throw error
  if (!data?.id) {
    throw new Error(`Plan not found for code: ${planCode}`)
  }

  return data.id as string
}

async function findUserIdFromCustomer(customerId: string | null) {
  if (!customerId) return null

  const { data, error } = await supabase
    .from('subscriptions')
    .select('user_id')
    .eq('provider_customer_id', customerId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error

  return data?.user_id ?? null
}

async function findUserIdFromEmail(email: string | null | undefined) {
  if (!email) return null

  // Tenta primeiro na tabela profiles (se existir)
  const { data: profileData, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle()

  if (!profileError && profileData?.id) return profileData.id as string

  // Fallback: busca diretamente em auth.users via service role
  const { data: authData, error: authError } = await supabase.auth.admin.listUsers()
  if (authError) throw authError

  const found = authData?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  )
  return found?.id ?? null
}

async function resolveUserId(params: {
  explicitUserId?: string | null
  customerId?: string | null
  email?: string | null
  clientReferenceId?: string | null
}) {
  if (params.explicitUserId) return params.explicitUserId
  if (params.clientReferenceId) return params.clientReferenceId

  const byCustomer = await findUserIdFromCustomer(params.customerId ?? null)
  if (byCustomer) return byCustomer

  return await findUserIdFromEmail(params.email ?? null)
}

async function upsertSubscription(input: UpsertSubscriptionInput) {
  const planId = await getPlanIdByCode(input.planCode)

  // 1. Tenta encontrar pelo provider_subscription_id (mais específico)
  const { data: existingByProvider, error: existingByProviderError } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('provider_subscription_id', input.subscriptionId)
    .maybeSingle()

  if (existingByProviderError) throw existingByProviderError

  const payload = {
    user_id: input.userId,
    plan_id: planId,
    status: input.status,
    provider: 'stripe',
    provider_customer_id: input.customerId,
    provider_subscription_id: input.subscriptionId,
    billing_cycle: input.billingCycle,
    current_period_starts_at: input.currentPeriodStartsAt,
    current_period_ends_at: input.currentPeriodEndsAt,
    cancel_at_period_end: input.cancelAtPeriodEnd,
    cancelled_at: input.cancelledAt,
    updated_at: new Date().toISOString(),
  }

  // Se já existe pelo provider_subscription_id, atualiza diretamente
  if (existingByProvider?.id) {
    const { error } = await supabase
      .from('subscriptions')
      .update(payload)
      .eq('id', existingByProvider.id)

    if (error) throw error
    console.log('stripe-webhook: updated subscription by provider_subscription_id', existingByProvider.id)
    return
  }

  // 2. Tenta encontrar pelo user_id (pode ter uma free/antiga)
  const { data: existingByUser, error: existingByUserError } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('user_id', input.userId)
    .maybeSingle()

  if (existingByUserError) throw existingByUserError

  if (existingByUser?.id) {
    // Atualiza a subscription existente do usuário para o novo plano
    const { error } = await supabase
      .from('subscriptions')
      .update(payload)
      .eq('id', existingByUser.id)

    if (error) throw error
    console.log('stripe-webhook: updated existing subscription for user', input.userId)
    return
  }

  // 3. Insere nova subscription
  const { error } = await supabase.from('subscriptions').insert(payload)

  if (error) {
    // Se houve conflito de user_id, tenta upsert como última tentativa
    if (error.code === '23505') {
      const { error: upsertError } = await supabase.from('subscriptions').upsert(payload, {
        onConflict: 'user_id',
      })
      if (upsertError) throw upsertError
      console.log('stripe-webhook: upserted subscription on conflict for user', input.userId)
      return
    }
    throw error
  }
  console.log('stripe-webhook: inserted new subscription for user', input.userId)
}

async function upsertFromSubscription(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null
  const price = sub.items.data[0]?.price ?? null
  const priceId = price?.id ?? null
  const userId = await resolveUserId({
    explicitUserId: sub.metadata?.user_id ?? null,
    customerId,
  })

  if (!userId) {
    console.log('stripe-webhook: subscription without resolvable user', sub.id)
    return
  }

  await upsertSubscription({
    userId,
    planCode: planCodeFromPriceId(priceId),
    status: mapStatus(sub.status),
    customerId,
    subscriptionId: sub.id,
    currentPeriodStartsAt: toIsoFromUnix(
      (sub as Stripe.Subscription & { current_period_start?: number }).current_period_start ?? null,
    ),
    currentPeriodEndsAt: toIsoFromUnix(
      (sub as Stripe.Subscription & { current_period_end?: number }).current_period_end ?? null,
    ),
    cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
    cancelledAt: toIsoFromUnix(sub.canceled_at ?? null),
    billingCycle: billingCycleFromPrice(price),
  })
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const signature = req.headers.get('stripe-signature')
  if (!signature) {
    return new Response('Missing stripe-signature header', { status: 400 })
  }

  const body = await req.text()

  let event: Stripe.Event

  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret)
  } catch (error) {
    console.error('stripe-webhook: invalid signature', error)
    return new Response('Invalid signature', { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id

        if (!subscriptionId) {
          break
        }

        const sub = await stripe.subscriptions.retrieve(subscriptionId, {
          expand: ['items.data.price'],
        })

        const sessionUserId = await resolveUserId({
          explicitUserId: session.metadata?.user_id ?? null,
          clientReferenceId: session.client_reference_id ?? null,
          customerId:
            typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null,
          email: session.customer_details?.email ?? session.customer_email ?? null,
        })

        if (sessionUserId && !sub.metadata?.user_id) {
          await stripe.subscriptions.update(sub.id, {
            metadata: {
              ...sub.metadata,
              user_id: sessionUserId,
              plan_code: session.metadata?.plan_code ?? 'pro',
              billing_cycle: session.metadata?.billing_cycle ?? 'monthly',
            },
          })

          sub.metadata = {
            ...sub.metadata,
            user_id: sessionUserId,
            plan_code: session.metadata?.plan_code ?? 'pro',
            billing_cycle: session.metadata?.billing_cycle ?? 'monthly',
          }
        }

        await upsertFromSubscription(sub)
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        await upsertFromSubscription(sub)
        break
      }

      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const subscriptionId =
          typeof invoice.subscription === 'string'
            ? invoice.subscription
            : invoice.subscription?.id

        if (!subscriptionId) {
          break
        }

        const sub = await stripe.subscriptions.retrieve(subscriptionId, {
          expand: ['items.data.price'],
        })

        await upsertFromSubscription(sub)
        break
      }

      default:
        console.log('stripe-webhook: ignored event', event.type)
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('stripe-webhook: handler error', error)
    return new Response('Webhook error', { status: 500 })
  }
})
