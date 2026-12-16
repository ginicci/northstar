'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { creditsEnabled, stripeTestModeReady } from '@/lib/credits/config'
import { attachCheckoutSession, createPendingPurchase, CreditError } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { requireUser } from '@/lib/session'
import { appUrl, stripe } from '@/lib/stripe'

const packageId = z.string().trim().min(1).max(40)

export async function buyCredits(formData: FormData) {
  if (!creditsEnabled()) redirect('/credits')
  const user = await requireUser('/credits')
  if (!stripeTestModeReady()) redirect('/credits?error=checkout_unavailable')

  const parsed = packageId.safeParse(formData.get('packageId'))
  if (!parsed.success) redirect('/credits?error=package')

  const forwardedHost = (await headers()).get('x-forwarded-host')
  const baseUrl = forwardedHost ? `https://${forwardedHost}` : appUrl()

  let checkoutUrl: string | null = null
  let failure = 'checkout'
  try {
    // Price and credit amount come from the database, never from the form.
    const { purchase, pkg } = await createPendingPurchase(db, { userId: user.id, packageId: parsed.data })
    const metadata = { kind: 'credits', purchaseId: purchase.id, userId: user.id }
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: purchase.currency,
              unit_amount: purchase.amountCents,
              product_data: { name: `${pkg.credits} Ginicci credits (${pkg.name})` },
            },
          },
        ],
        client_reference_id: user.id,
        customer_email: user.email,
        metadata,
        payment_intent_data: { metadata },
        success_url: `${baseUrl}/credits/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/credits?canceled=1`,
      },
      { idempotencyKey: `credits_checkout_${purchase.id}` },
    )
    await attachCheckoutSession(db, purchase.id, session.id)
    checkoutUrl = session.url
  } catch (error) {
    if (error instanceof CreditError && error.code === 'package_unavailable') failure = 'package'
    console.error('[credits] Checkout could not start', error instanceof Error ? error.message : error)
  }

  if (!checkoutUrl) redirect(`/credits?error=${failure}`)
  redirect(checkoutUrl)
}
