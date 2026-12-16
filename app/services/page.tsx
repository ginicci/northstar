import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { AppShell } from '@/components/credits/app-shell'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { eyebrow, pluralCredits } from '@/components/credits/ui'
import { getFeatureDefinition } from '@/lib/ai/features'
import { creditsEnabled } from '@/lib/credits/config'
import { listFeatures } from '@/lib/credits/ledger'
import { db } from '@/lib/db'

export const metadata: Metadata = {
  title: 'AI services — Ginicci',
  description: 'Research, strategy, planning and marketing services, paid for with Ginicci credits.',
}

export default async function ServicesPage() {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const features = await listFeatures(db, { activeOnly: true })

  return (
    <AppShell>
      <div className="flex flex-col gap-10">
        <section className="flex flex-col gap-4">
          <p className={eyebrow}>[ services ]</p>
          <h1 className="text-balance text-4xl font-light tracking-tight md:text-5xl">Pick a service. Describe the job.</h1>
          <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">
            Each run costs the credits shown. Failed runs are refunded automatically.
          </p>
        </section>
        <ul className="grid gap-4 md:grid-cols-2">
          {features.map((feature) => {
            const definition = getFeatureDefinition(feature.key)
            if (!definition) return null
            return (
              <li key={feature.key}>
                <Link
                  href={`/services/${feature.key}`}
                  className="flex h-full flex-col gap-4 border border-border bg-card p-6 transition-colors hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h2 className="text-lg font-medium text-foreground">{feature.name}</h2>
                    <span className="shrink-0 font-mono text-sm text-primary">{pluralCredits(feature.credits)}</span>
                  </div>
                  <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{definition.summary}</p>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </AppShell>
  )
}
