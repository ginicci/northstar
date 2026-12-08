'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getProductPlan } from '@/lib/products'
import { appUrl, stripe } from '@/lib/stripe'

export type CheckoutState = { error: string | null }

async function resolveBaseUrl() {
  const headersList = await headers()
  const forwardedHost = headersList.get('x-forwarded-host')
  return forwardedHost ? `https://${forwardedHost}` : appUrl()
}

export async function createCheckoutSession(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const productId = String(formData.get('productId') || '')
  const planId = String(formData.get('planId') || '')

  let checkoutUrl: string
  try {
    const { plan } = getProductPlan(productId, planId)
    const baseUrl = await resolveBaseUrl()
    const session = await stripe.checkout.sessions.create(
      {
        mode: plan.interval === 'one_time' ? 'payment' : 'subscription',
        line_items: [{ quantity: 1, price: plan.stripePriceId }],
        success_url: `${baseUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/cancel`,
        allow_promotion_codes: true,
        metadata: { productId, planId },
        ...(plan.interval === 'one_time' ? {} : { subscription_data: { metadata: { productId, planId } } }),
        integration_identifier: `ginicci_checkout_${Math.random().toString(36).slice(2, 10)}`,
      },
      { idempotencyKey: `checkout_${productId}_${planId}_${crypto.randomUUID()}` },
    )
    if (!session.url) throw new Error('Stripe did not return a checkout URL')
    checkoutUrl = session.url
  } catch (error) {
    console.error('[ginicci] Checkout session failed', error instanceof Error ? error.message : error)
    return { error: 'Checkout is temporarily unavailable. Please try again shortly or email hello@ginicci.com.' }
  }

  redirect(checkoutUrl)
}

export async function createPortalSession(formData: FormData) {
  const customerId = String(formData.get('customerId') || '')
  if (!customerId || !customerId.startsWith('cus_')) throw new Error('A valid Stripe customer is required')
  const session = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: `${appUrl()}/` })
  redirect(session.url)
}
