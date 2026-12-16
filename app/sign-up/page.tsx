import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { AuthForm } from '@/components/credits/auth-form'
import { CreditsDisabled } from '@/components/credits/credits-disabled'
import { creditsEnabled } from '@/lib/credits/config'
import { getCurrentUser, safeNextPath } from '@/lib/session'

export const metadata: Metadata = { title: 'Create account — Ginicci', robots: { index: false } }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await connection()
  if (!creditsEnabled()) return <CreditsDisabled />
  const next = safeNextPath((await searchParams).next)
  if (await getCurrentUser()) redirect(next)
  return <AuthForm mode="sign-up" next={next} />
}
