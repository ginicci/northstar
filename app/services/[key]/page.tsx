import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { AppShell } from '@/components/credits/app-shell'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { RunForm } from '@/components/credits/run-form'
import { eyebrow, pluralCredits, secondaryButton } from '@/components/credits/ui'
import { getFeatureDefinition } from '@/lib/ai/features'
import { STAND_IN_NOTICE } from '@/lib/ai/generate'
import { aiMode, creditsEnabled } from '@/lib/credits/config'
import { getBalance, getFeature } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const definition = getFeatureDefinition((await params).key)
  return { title: definition ? `${definition.name} — Ginicci` : 'Service — Ginicci', description: definition?.summary }
}

export default async function ServicePage({ params }: { params: Promise<{ key: string }> }) {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const { key } = await params
  const definition = getFeatureDefinition(key)
  const feature = definition ? await getFeature(db, key) : null
  if (!definition || !feature?.active) notFound()

  const user = await getCurrentUser()
  const balance = user ? await getBalance(db, user.id) : 0

  return (
    <AppShell>
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <Link href="/services" className="inline-flex min-h-11 items-center self-start text-sm text-muted-foreground hover:text-foreground">
          {'\u2190 All services'}
        </Link>
        <section className="flex flex-col gap-4">
          <p className={eyebrow}>{`[ ${pluralCredits(feature.credits)} per run ]`}</p>
          <h1 className="text-balance text-4xl font-light tracking-tight">{feature.name}</h1>
          <p className="text-pretty leading-relaxed text-muted-foreground">{definition.summary}</p>
          {aiMode() === 'stand-in' ? (
            <p className="border border-border p-3 font-mono text-xs leading-relaxed text-muted-foreground">{STAND_IN_NOTICE}</p>
          ) : null}
        </section>

        {user ? (
          <RunForm
            featureKey={definition.key}
            inputLabel={definition.inputLabel}
            placeholder={definition.placeholder}
            cost={feature.credits}
            initialBalance={balance}
          />
        ) : (
          <div className="flex flex-col gap-4 border border-border p-6">
            <p className="text-sm text-muted-foreground">Sign in to use this service with your credits.</p>
            <Link href={`/sign-in?next=${encodeURIComponent(`/services/${key}`)}`} className={secondaryButton}>
              Sign in
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  )
}
