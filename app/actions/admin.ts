'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { adjustCredits, CreditError, updateFeature, updatePackage } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getAdmin } from '@/lib/session'

export type AdminState = { ok: boolean; message: string } | null

const notAuthorized: AdminState = { ok: false, message: 'You do not have permission to do that.' }

const checkbox = z.preprocess((v) => v === 'on' || v === 'true', z.boolean())

const packageForm = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  credits: z.coerce.number().int().min(1).max(100000),
  priceDollars: z.coerce.number().min(0.5).max(10000),
  active: checkbox,
})

const featureForm = z.object({
  key: z.string().min(1).max(40),
  credits: z.coerce.number().int().min(1).max(1000),
  active: checkbox,
})

const adjustForm = z.object({
  userId: z.string().min(1).max(100),
  delta: z.coerce.number().int().min(-100000).max(100000).refine((n) => n !== 0, 'Amount cannot be zero'),
  note: z.string().trim().min(3).max(200),
  requestId: z.uuid(),
})

function failure(error: unknown): AdminState {
  if (error instanceof CreditError) return { ok: false, message: error.message }
  console.error('[admin] Action failed', error instanceof Error ? error.message : error)
  return { ok: false, message: 'Something went wrong. Nothing was changed.' }
}

export async function savePackage(_prev: AdminState, formData: FormData): Promise<AdminState> {
  if (!(await getAdmin())) return notAuthorized
  const parsed = packageForm.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, message: 'Check the name, credits (1 to 100,000) and price ($0.50 or more).' }
  const { id, priceDollars, ...rest } = parsed.data
  try {
    await updatePackage(db, id, { ...rest, priceCents: Math.round(priceDollars * 100) })
  } catch (error) {
    return failure(error)
  }
  revalidatePath('/admin')
  revalidatePath('/credits')
  return { ok: true, message: 'Package saved.' }
}

export async function saveFeature(_prev: AdminState, formData: FormData): Promise<AdminState> {
  if (!(await getAdmin())) return notAuthorized
  const parsed = featureForm.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, message: 'Cost must be a whole number from 1 to 1,000.' }
  const { key, ...rest } = parsed.data
  try {
    await updateFeature(db, key, rest)
  } catch (error) {
    return failure(error)
  }
  revalidatePath('/admin')
  revalidatePath('/services')
  return { ok: true, message: 'Cost saved.' }
}

export async function adjustCustomerCredits(_prev: AdminState, formData: FormData): Promise<AdminState> {
  const admin = await getAdmin()
  if (!admin) return notAuthorized
  const parsed = adjustForm.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, message: 'Enter a non-zero whole number and a reason of at least 3 characters.' }
  const { userId, delta, note, requestId } = parsed.data
  try {
    await adjustCredits(db, { actorId: admin.id, userId, delta, note, idempotencyKey: `${admin.id}:${requestId}` })
  } catch (error) {
    return failure(error)
  }
  revalidatePath('/admin')
  return { ok: true, message: `${delta > 0 ? 'Added' : 'Removed'} ${Math.abs(delta)} credits.` }
}
