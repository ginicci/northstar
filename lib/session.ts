import 'server-only'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/auth'
import { creditsEnabled } from '@/lib/credits/config'
import { getRole } from '@/lib/credits/ledger'
import { db } from '@/lib/db'

export async function getCurrentUser() {
  if (!creditsEnabled()) return null
  const session = await getAuth().api.getSession({ headers: await headers() })
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email, name: session.user.name }
}

export async function requireUser(next: string) {
  const user = await getCurrentUser()
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`)
  return user
}

/** Checks the role in the database on every call, so a revoked admin loses access immediately. */
export async function getAdmin() {
  const user = await getCurrentUser()
  if (!user) return null
  return (await getRole(db, user.id)) === 'admin' ? user : null
}

export function safeNextPath(value: unknown, fallback = '/account/credits') {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : fallback
}
