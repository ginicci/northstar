import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { AppShell } from '@/components/credits/app-shell'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { TransactionList } from '@/components/credits/transaction-list'
import { eyebrow, formatDate, formatUsd, primaryButton, secondaryButton } from '@/components/credits/ui'
import { creditsEnabled } from '@/lib/credits/config'
import { getWallet } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import type { PurchaseStatus } from '@/lib/db/schema'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Wallet — Ginicci', robots: { index: false } }

const statusLabel: Record<PurchaseStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  expired: 'Not completed',
  review: 'In review',
}

export default async function WalletPage() {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const user = await requireUser('/account/credits')
  const wallet = await getWallet(db, user.id)
  const purchases = wallet.purchases.filter((p) => p.status !== 'expired' || p.stripeSessionId)

  return (
    <AppShell>
      <div className="flex flex-col gap-12">
        <section className="flex flex-col gap-6">
          <p className={eyebrow}>[ wallet ]</p>
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">Available balance</p>
            <p className="font-mono text-6xl text-foreground">{wallet.balance.toLocaleString('en-US')}</p>
            <p className="text-sm text-muted-foreground">credits</p>
          </div>
          <dl className="grid grid-cols-2 gap-px border border-border bg-border">
            <div className="flex flex-col gap-1 bg-background p-4">
              <dt className="text-xs text-muted-foreground">Purchased</dt>
              <dd className="font-mono text-lg">{wallet.purchased.toLocaleString('en-US')}</dd>
            </div>
            <div className="flex flex-col gap-1 bg-background p-4">
              <dt className="text-xs text-muted-foreground">Spent</dt>
              <dd className="font-mono text-lg">{wallet.spent.toLocaleString('en-US')}</dd>
            </div>
          </dl>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/services" className={primaryButton}>Use a service</Link>
            <Link href="/credits" className={secondaryButton}>Buy credits</Link>
          </div>
        </section>

        <section aria-labelledby="history-heading" className="flex flex-col gap-4">
          <h2 id="history-heading" className="text-lg font-medium">History</h2>
          <TransactionList rows={wallet.ledger} />
        </section>

        {purchases.length > 0 ? (
          <section aria-labelledby="purchases-heading" className="flex flex-col gap-4">
            <h2 id="purchases-heading" className="text-lg font-medium">Purchases</h2>
            <ul className="flex flex-col border-t border-border">
              {purchases.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-4 border-b border-border py-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm">{`${p.credits} credits · ${formatUsd(p.amountCents)}`}</span>
                    <span className="font-mono text-xs text-muted-foreground">{formatDate(p.createdAt)}</span>
                  </div>
                  <span className="shrink-0 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                    {statusLabel[p.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AppShell>
  )
}
