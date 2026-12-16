'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { FEATURE_KEYS, getFeatureDefinition } from '@/lib/ai/features'
import { runFeature } from '@/lib/ai/generate'
import { creditsEnabled } from '@/lib/credits/config'
import { completeRun, CreditError, getBalance, refundRun, reserveRun } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'

export type RunState =
  | { status: 'idle' }
  | { status: 'success'; output: string; charged: number; balance: number; replayed: boolean }
  | { status: 'error'; message: string; code?: string; balance?: number }
  | { status: 'pending'; message: string }

const request = z.object({
  featureKey: z.enum(FEATURE_KEYS),
  input: z.string().trim().min(10).max(4000),
  requestId: z.uuid(),
})

export async function runAiFeature(_prev: RunState, formData: FormData): Promise<RunState> {
  if (!creditsEnabled()) return { status: 'error', message: 'Credits are not available yet.' }
  const user = await getCurrentUser()
  if (!user) return { status: 'error', message: 'Please sign in again to continue.', code: 'signed_out' }

  const parsed = request.safeParse({
    featureKey: formData.get('featureKey'),
    input: formData.get('input'),
    requestId: formData.get('requestId'),
  })
  if (!parsed.success) {
    return { status: 'error', message: 'Please describe your request in 10 to 4,000 characters.' }
  }
  const { featureKey, input, requestId } = parsed.data
  const definition = getFeatureDefinition(featureKey)!

  let reservation: Awaited<ReturnType<typeof reserveRun>>
  try {
    reservation = await reserveRun(db, {
      userId: user.id,
      featureKey,
      idempotencyKey: `${user.id}:${requestId}`,
      input,
    })
  } catch (error) {
    if (error instanceof CreditError) {
      return { status: 'error', message: error.message, code: error.code, balance: await getBalance(db, user.id) }
    }
    console.error('[credits] Reservation failed', error instanceof Error ? error.message : error)
    return { status: 'error', message: 'Something went wrong. You were not charged.' }
  }

  const { run, replayed } = reservation
  if (replayed) {
    if (run.status === 'succeeded') {
      return { status: 'success', output: run.output ?? '', charged: run.credits, balance: await getBalance(db, user.id), replayed: true }
    }
    if (run.status === 'refunded') {
      return { status: 'error', message: 'That request failed and its credits were returned.' }
    }
    return { status: 'pending', message: 'This request is still running. Please wait a moment and try again.' }
  }

  try {
    const output = await runFeature(definition, input)
    await completeRun(db, run.id, output)
    revalidatePath('/account/credits')
    return { status: 'success', output, charged: run.credits, balance: await getBalance(db, user.id), replayed: false }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error'
    console.error('[credits] AI run failed, refunding', { runId: run.id, reason })
    await refundRun(db, run.id, reason)
    revalidatePath('/account/credits')
    return {
      status: 'error',
      message: `The service could not finish, so your ${run.credits} credits were returned.`,
      balance: await getBalance(db, user.id),
    }
  }
}
