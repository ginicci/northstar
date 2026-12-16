import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { closePurchase, fulfillPurchase } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { stripe } from '@/lib/stripe'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function handleCreditEvent(event: Stripe.Event, session: Stripe.Checkout.Session) {
  // Without the database we cannot record the purchase; a non-2xx makes Stripe retry later.
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: 'Credit store unavailable' }, { status: 503 })
  }
  const purchaseId = session.metadata?.purchaseId
  if (!purchaseId || !UUID.test(purchaseId)) {
    console.warn('[credits] Webhook without a valid purchase id', { sessionId: session.id })
    return NextResponse.json({ received: true })
  }

  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const result = await fulfillPurchase(db, {
        purchaseId,
        sessionId: session.id,
        userId: session.client_reference_id,
        amountTotal: session.amount_total,
        currency: session.currency,
        paymentStatus: session.payment_status,
        livemode: event.livemode,
        paymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : (session.payment_intent?.id ?? null),
      })
      if (result === 'flagged_for_review' || result === 'not_found') {
        console.warn('[credits] Purchase not credited', { purchaseId, sessionId: session.id, result })
      } else {
        console.info('[credits] Purchase processed', { purchaseId, result })
      }
    } else if (event.type === 'checkout.session.async_payment_failed') {
      await closePurchase(db, purchaseId, 'failed')
    } else if (event.type === 'checkout.session.expired') {
      await closePurchase(db, purchaseId, 'expired')
    }
  } catch (error) {
    console.error('[credits] Webhook processing failed', { purchaseId, error: error instanceof Error ? error.message : error })
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 })
  }
  return NextResponse.json({ received: true })
}

export async function POST(request: Request) {
  const signature = (await headers()).get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!signature || !secret) return NextResponse.json({ error: 'Webhook not configured' }, { status: 400 })
  const body = await request.text()
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret)
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  if (event.type.startsWith('checkout.session.')) {
    const session = event.data.object as Stripe.Checkout.Session
    if (session.metadata?.kind === 'credits') return handleCreditEvent(event, session)
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object as Stripe.Checkout.Session
    if (session.payment_status === 'paid' || event.type === 'checkout.session.completed') {
      console.info('[ginicci] Payment fulfilled', { sessionId: session.id, customerId: session.customer, metadata: session.metadata })
    }
  }
  return NextResponse.json({ received: true })
}
