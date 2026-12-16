import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { AdjustForm, FeatureForm, PackageForm } from '@/components/credits/admin-forms'
import { AppShell } from '@/components/credits/app-shell'
import { TransactionList } from '@/components/credits/transaction-list'
import { eyebrow, field, pluralCredits, secondaryButton } from '@/components/credits/ui'
import { creditsEnabled } from '@/lib/credits/config'
import { findCustomers, listFeatures, listPackages, recentTransactions } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Admin — Ginicci', robots: { index: false } }

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await connection()
  if (!creditsEnabled()) notFound()
  // Non-admins get a 404 so the dashboard's existence is not revealed.
  if (!(await getAdmin())) notFound()

  const q = typeof (await searchParams).q === 'string' ? (await searchParams).q!.slice(0, 100) : ''
  const [packages, features, customers, transactions] = await Promise.all([
    listPackages(db, { activeOnly: false }),
    listFeatures(db, { activeOnly: false }),
    findCustomers(db, q),
    recentTransactions(db, 50),
  ])

  return (
    <AppShell>
      <div className="flex flex-col gap-14">
        <section className="flex flex-col gap-3">
          <p className={eyebrow}>[ admin ]</p>
          <h1 className="text-balance text-4xl font-light tracking-tight">Credits control room</h1>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
            Price changes apply to new checkouts only. Every adjustment is written to the ledger with your name.
          </p>
        </section>

        <section aria-labelledby="customers-heading" className="flex flex-col gap-5">
          <h2 id="customers-heading" className="text-lg font-medium">Customers</h2>
          <form role="search" className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="customer-search" className="sr-only">Search by email or name</label>
            <input id="customer-search" name="q" type="search" defaultValue={q} placeholder="Search email or name" className={field} />
            <button type="submit" className={secondaryButton}>Search</button>
          </form>
          {customers.length === 0 ? (
            <p className="border border-border p-6 text-sm text-muted-foreground">No customers found.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {customers.map((c) => (
                <li key={c.id} className="flex flex-col gap-4 border border-border p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="truncate text-sm text-foreground">{c.email}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {c.role === 'admin' ? `${c.name} · admin` : c.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-sm text-primary">{pluralCredits(c.balance)}</span>
                  </div>
                  <AdjustForm userId={c.id} email={c.email} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="packages-admin-heading" className="flex flex-col gap-5">
          <h2 id="packages-admin-heading" className="text-lg font-medium">Packages</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {packages.map((pkg) => <PackageForm key={pkg.id} pkg={pkg} />)}
          </div>
        </section>

        <section aria-labelledby="features-admin-heading" className="flex flex-col gap-5">
          <h2 id="features-admin-heading" className="text-lg font-medium">Service costs</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {features.map((feature) => <FeatureForm key={feature.key} feature={feature} />)}
          </div>
        </section>

        <section aria-labelledby="recent-heading" className="flex flex-col gap-5">
          <h2 id="recent-heading" className="text-lg font-medium">Recent transactions</h2>
          <TransactionList rows={transactions} showEmail />
        </section>
      </div>
    </AppShell>
  )
}
