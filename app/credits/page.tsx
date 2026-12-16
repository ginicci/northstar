import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { buyCredits } from '@/app/actions/credits'
import { AppShell } from '@/components/credits/app-shell'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { eyebrow, formatUsd, pluralCredits, primaryButton, secondaryButton } from '@/components/credits/ui'
import { creditsEnabled, stripeTestModeReady } from '@/lib/credits/config'
import { listFeatures, listPackages } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Credits — Ginicci',
  description: 'Buy Ginicci credits and spend them on AI research, strategy and planning services.',
}

const errors: Record<string, string> = {
  checkout: 'Checkout could not start. You were not charged. Please try again.',
  checkout_unavailable: 'Checkout is not available right now. You were not charged.',
  package: 'That package is no longer available.',
}

export default async function CreditsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; canceled?: string }>
}) {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const params = await searchParams
  const [user, packages, features] = await Promise.all([
    getCurrentUser(),
    listPackages(db, { activeOnly: true }),
    listFeatures(db, { activeOnly: true }),
  ])
  const checkoutReady = stripeTestModeReady()
  const message = params.error ? (errors[params.error] ?? errors.checkout) : null

  return (
    <AppShell>
      <div className="flex flex-col gap-12">
        <section className="flex flex-col gap-4">
          <p className={eyebrow}>[ credits ]</p>
          <h1 className="text-balance text-4xl font-light tracking-tight md:text-5xl">
            Buy once. Spend on the AI service you need.
          </h1>
          <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">
            Credits never expire. If a service fails to finish, its credits go straight back to your balance.
          </p>
        </section>

        {message ? (
          <p role="alert" className="border border-destructive/50 bg-destructive/10 p-4 text-sm text-foreground">
            {message}
          </p>
        ) : null}
        {params.canceled ? (
          <p role="status" className="border border-border p-4 text-sm text-muted-foreground">
            Checkout was canceled. You were not charged.
          </p>
        ) : null}
        {checkoutReady ? (
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Stripe test mode — no real charges
          </p>
        ) : (
          <p role="status" className="border border-border p-4 text-sm text-muted-foreground">
            Checkout is not open yet. You can still browse packages and services.
          </p>
        )}

        <section aria-labelledby="packages-heading" className="flex flex-col gap-5">
          <h2 id="packages-heading" className="text-lg font-medium">Packages</h2>
          <ul className="grid gap-4 md:grid-cols-3">
            {packages.map((pkg) => (
              <li key={pkg.id} className="flex flex-col gap-6 border border-border bg-card p-6">
                <div className="flex flex-col gap-1">
                  <p className="text-sm text-muted-foreground">{pkg.name}</p>
                  <p className="font-mono text-4xl text-foreground">{pkg.credits.toLocaleString('en-US')}</p>
                  <p className="text-sm text-muted-foreground">credits</p>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-t border-border pt-4">
                  <span className="text-2xl font-light">{formatUsd(pkg.priceCents)}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {`${formatUsd(Math.round(pkg.priceCents / pkg.credits))}/credit`}
                  </span>
                </div>
                {user ? (
                  <form action={buyCredits}>
                    <input type="hidden" name="packageId" value={pkg.id} />
                    <button type="submit" disabled={!checkoutReady} className={`${primaryButton} w-full`}>
                      {`Buy ${pluralCredits(pkg.credits)}`}
                    </button>
                  </form>
                ) : (
                  <Link href="/sign-in?next=%2Fcredits" className={`${secondaryButton} w-full`}>
                    Sign in to buy
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="costs-heading" className="flex flex-col gap-5">
          <h2 id="costs-heading" className="text-lg font-medium">What credits buy</h2>
          <ul className="flex flex-col border-t border-border">
            {features.map((feature) => (
              <li key={feature.key} className="border-b border-border">
                <Link
                  href={`/services/${feature.key}`}
                  className="flex min-h-14 items-center justify-between gap-4 py-3 transition-colors hover:text-primary"
                >
                  <span>{feature.name}</span>
                  <span className="shrink-0 font-mono text-sm text-muted-foreground">{pluralCredits(feature.credits)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  )
}
