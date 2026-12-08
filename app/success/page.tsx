import type { Metadata } from 'next'
import Link from 'next/link'
import { stripe } from '@/lib/stripe'

export const metadata: Metadata = {
  title: 'Order status — Ginicci',
  robots: { index: false },
}

async function getVerifiedSession(sessionId: string | undefined) {
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    return session.status === 'complete' ? session : null
  } catch {
    return null
  }
}

export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams
  const session = await getVerifiedSession(sessionId)
  const paid = session?.payment_status === 'paid' || session?.payment_status === 'no_payment_required'

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-24">
      <div className="w-full max-w-xl border border-border bg-card p-10 text-center md:p-16">
        {session ? (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-primary">
              {paid ? '[ payment received ]' : '[ payment processing ]'}
            </p>
            <h1 className="mt-7 text-balance text-4xl font-light tracking-tight md:text-5xl">Thank you for building with us.</h1>
            <p className="mt-6 leading-7 text-muted-foreground">
              {paid
                ? "Your payment was received. We'll send the next steps to the email used at checkout."
                : "Your order is confirmed and your payment is processing. We'll email you once it clears."}
            </p>
            <p className="mt-8 break-all font-mono text-xs text-muted-foreground">Reference: {session.id}</p>
          </>
        ) : (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.28em] text-muted-foreground">[ order not found ]</p>
            <h1 className="mt-7 text-balance text-4xl font-light tracking-tight md:text-5xl">We couldn&apos;t confirm this order.</h1>
            <p className="mt-6 leading-7 text-muted-foreground">
              If you completed a purchase, check your email for a receipt or contact{' '}
              <a href="mailto:hello@ginicci.com" className="text-primary underline underline-offset-4">hello@ginicci.com</a>.
            </p>
          </>
        )}
        <Link href="/" className="mt-10 inline-flex min-h-11 items-center bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-85">Return to Ginicci</Link>
      </div>
    </main>
  )
}
