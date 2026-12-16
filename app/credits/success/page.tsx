import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { AppShell } from '@/components/credits/app-shell'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { eyebrow, pluralCredits, primaryButton, secondaryButton } from '@/components/credits/ui'
import { creditsEnabled } from '@/lib/credits/config'
import { getBalance, getPurchaseForUser } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Purchase — Ginicci', robots: { index: false } }

export default async function PurchaseSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>
}) {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const user = await requireUser('/account/credits')
  const sessionId = (await searchParams).session_id
  // Only the webhook credits accounts; this page just reports what the ledger says.
  const purchase =
    typeof sessionId === 'string' && sessionId.length < 200 ? await getPurchaseForUser(db, user.id, sessionId) : null
  const balance = await getBalance(db, user.id)

  const copy = !purchase
    ? { title: 'We could not find that purchase.', body: 'If you were charged, it will appear in your wallet shortly.' }
    : purchase.status === 'paid'
      ? { title: `${pluralCredits(purchase.credits)} added.`, body: `Your balance is now ${pluralCredits(balance)}.` }
      : purchase.status === 'pending'
        ? { title: 'Payment received. Confirming...', body: 'Credits usually appear within a minute. Refresh this page to check.' }
        : purchase.status === 'review'
          ? { title: 'Your purchase is being reviewed.', body: 'Something did not match, so we are checking it by hand. Contact us if you have questions.' }
          : { title: 'This payment did not go through.', body: 'You were not charged and no credits were added.' }

  return (
    <AppShell>
      <div className="mx-auto flex max-w-lg flex-col gap-6">
        <p className={eyebrow}>[ purchase ]</p>
        <h1 className="text-balance text-3xl font-light tracking-tight">{copy.title}</h1>
        <p className="text-pretty leading-relaxed text-muted-foreground">{copy.body}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/services" className={primaryButton}>Use a service</Link>
          <Link href="/account/credits" className={secondaryButton}>View wallet</Link>
        </div>
      </div>
    </AppShell>
  )
}
