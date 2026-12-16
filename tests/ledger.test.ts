import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import * as schema from '@/lib/db/schema'
import {
  adjustCredits,
  closePurchase,
  completeRun,
  createPendingPurchase,
  CreditError,
  fulfillPurchase,
  getBalance,
  getWallet,
  refundRun,
  reserveRun,
  updateFeature,
  type Db,
  type PaidSession,
} from '@/lib/credits/ledger'

const migration = readFileSync(path.join(__dirname, '..', 'db/migrations/0001_credits.sql'), 'utf8')

let db: Db
let client: PGlite

async function addUser(id: string) {
  await db.insert(schema.user).values({ id, name: id, email: `${id}@example.com` })
}

async function grant(userId: string, credits: number) {
  await adjustCredits(db, { actorId: 'admin', userId, delta: credits, note: 'seed', idempotencyKey: crypto.randomUUID() })
}

function paidSession(purchaseId: string, overrides: Partial<PaidSession> = {}): PaidSession {
  return {
    purchaseId,
    sessionId: 'cs_test_1',
    userId: 'alice',
    amountTotal: 3000,
    currency: 'usd',
    paymentStatus: 'paid',
    livemode: false,
    paymentIntentId: 'pi_test_1',
    ...overrides,
  }
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof CreditError && e.code === code)
}

async function ledgerMatchesBalance(userId: string) {
  const [{ total }] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.creditLedger.delta}), 0)::int` })
    .from(schema.creditLedger)
    .where(eq(schema.creditLedger.userId, userId))
  return Number(total) === (await getBalance(db, userId))
}

beforeEach(async () => {
  client = new PGlite()
  await client.exec(migration)
  db = drizzle(client, { schema }) as unknown as Db
  await addUser('alice')
  await addUser('bob')
})

describe('migration', () => {
  it('seeds the approved packages and feature costs', async () => {
    const packages = await db.select().from(schema.creditPackages).orderBy(schema.creditPackages.sortOrder)
    expect(packages.map((p) => [p.credits, p.priceCents])).toEqual([
      [10, 3000],
      [20, 5500],
      [50, 12500],
      [100, 22500],
    ])
    const features = await db.select().from(schema.aiFeatures).orderBy(schema.aiFeatures.sortOrder)
    expect(features.map((f) => [f.key, f.credits])).toEqual([
      ['researcher', 2],
      ['strategist', 3],
      ['strategy-brief', 5],
      ['advanced-analysis', 8],
      ['premium-workflow', 10],
    ])
  })

  it('can be re-run safely', async () => {
    await expect(client.exec(migration)).resolves.toBeDefined()
  })

  it('keeps the ledger append-only', async () => {
    await grant('alice', 5)
    await expect(db.update(schema.creditLedger).set({ delta: 500 })).rejects.toThrow()
    await expect(db.delete(schema.creditLedger)).rejects.toThrow()
  })

  it('rejects negative balances at the database level', async () => {
    await expect(db.insert(schema.creditBalances).values({ userId: 'alice', balance: -1 })).rejects.toThrow()
  })
})

describe('purchases', () => {
  it('prices from the server and credits once after a verified payment', async () => {
    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'starter' })
    expect(purchase.amountCents).toBe(3000)
    expect(purchase.credits).toBe(10)

    expect(await fulfillPurchase(db, paidSession(purchase.id))).toBe('credited')
    expect(await getBalance(db, 'alice')).toBe(10)
  })

  it('ignores a duplicate or concurrent webhook delivery', async () => {
    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'growth' })
    const session = paidSession(purchase.id, { amountTotal: 12500 })
    const results = await Promise.all([fulfillPurchase(db, session), fulfillPurchase(db, session)])
    expect(results.sort()).toEqual(['already_credited', 'credited'])
    expect(await fulfillPurchase(db, session)).toBe('already_credited')
    expect(await getBalance(db, 'alice')).toBe(50)
  })

  it.each([
    ['a different amount', { amountTotal: 1 }],
    ['a different currency', { currency: 'eur' }],
    ['a different customer', { userId: 'bob' }],
    ['live mode', { livemode: true }],
  ])('flags %s for review without crediting', async (_label, override) => {
    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'starter' })
    expect(await fulfillPurchase(db, paidSession(purchase.id, override))).toBe('flagged_for_review')
    expect(await getBalance(db, 'alice')).toBe(0)
  })

  it('does not credit an unpaid session', async () => {
    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'starter' })
    expect(await fulfillPurchase(db, paidSession(purchase.id, { paymentStatus: 'unpaid' }))).toBe('not_paid')
    expect(await getBalance(db, 'alice')).toBe(0)
  })

  it('refuses inactive packages and closes abandoned checkouts', async () => {
    await db.update(schema.creditPackages).set({ active: false }).where(eq(schema.creditPackages.id, 'scale'))
    await expectCode(createPendingPurchase(db, { userId: 'alice', packageId: 'scale' }), 'package_unavailable')

    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'starter' })
    await closePurchase(db, purchase.id, 'expired')
    const [row] = await db.select().from(schema.creditPurchases).where(eq(schema.creditPurchases.id, purchase.id))
    expect(row.status).toBe('expired')
  })
})

describe('spending', () => {
  const input = 'Plan a launch for a neighborhood bakery'

  it('charges the server-side cost and records the run', async () => {
    await grant('alice', 10)
    const { run, replayed } = await reserveRun(db, { userId: 'alice', featureKey: 'strategist', idempotencyKey: 'k1', input })
    expect(replayed).toBe(false)
    expect(run.credits).toBe(3)
    expect(await getBalance(db, 'alice')).toBe(7)
  })

  it('stops at zero instead of going negative', async () => {
    await grant('alice', 4)
    await expectCode(
      reserveRun(db, { userId: 'alice', featureKey: 'strategy-brief', idempotencyKey: 'k1', input }),
      'insufficient_credits',
    )
    expect(await getBalance(db, 'alice')).toBe(4)
  })

  it('never lets two simultaneous spends use the same credits', async () => {
    await grant('alice', 5)
    const attempts = await Promise.allSettled([
      reserveRun(db, { userId: 'alice', featureKey: 'strategist', idempotencyKey: 'a', input }),
      reserveRun(db, { userId: 'alice', featureKey: 'strategist', idempotencyKey: 'b', input }),
    ])
    expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1)
    expect(await getBalance(db, 'alice')).toBe(2)
  })

  it('does not charge twice for a retried request', async () => {
    await grant('alice', 10)
    const params = { userId: 'alice', featureKey: 'researcher', idempotencyKey: 'retry', input }
    const [first, second] = await Promise.all([reserveRun(db, params), reserveRun(db, params)])
    expect(first.run.id).toBe(second.run.id)
    expect(await getBalance(db, 'alice')).toBe(8)
  })

  it('rejects another customer reusing a request key', async () => {
    await grant('alice', 10)
    await grant('bob', 10)
    await reserveRun(db, { userId: 'alice', featureKey: 'researcher', idempotencyKey: 'shared', input })
    await expectCode(
      reserveRun(db, { userId: 'bob', featureKey: 'researcher', idempotencyKey: 'shared', input }),
      'conflict',
    )
  })

  it('refunds a failed run exactly once', async () => {
    await grant('alice', 10)
    const { run } = await reserveRun(db, { userId: 'alice', featureKey: 'advanced-analysis', idempotencyKey: 'f', input })
    expect(await getBalance(db, 'alice')).toBe(2)
    const results = await Promise.all([refundRun(db, run.id, 'timeout'), refundRun(db, run.id, 'timeout')])
    expect(results.sort()).toEqual([false, true])
    expect(await getBalance(db, 'alice')).toBe(10)
  })

  it('cannot refund a run that succeeded', async () => {
    await grant('alice', 10)
    const { run } = await reserveRun(db, { userId: 'alice', featureKey: 'researcher', idempotencyKey: 's', input })
    await completeRun(db, run.id, 'done')
    expect(await refundRun(db, run.id, 'late failure')).toBe(false)
    expect(await getBalance(db, 'alice')).toBe(8)
  })

  it('uses updated costs and blocks disabled services', async () => {
    await grant('alice', 20)
    await updateFeature(db, 'researcher', { credits: 4, active: true })
    const { run } = await reserveRun(db, { userId: 'alice', featureKey: 'researcher', idempotencyKey: 'c', input })
    expect(run.credits).toBe(4)
    await updateFeature(db, 'strategist', { credits: 3, active: false })
    await expectCode(
      reserveRun(db, { userId: 'alice', featureKey: 'strategist', idempotencyKey: 'd', input }),
      'feature_unavailable',
    )
  })
})

describe('admin adjustments and wallet', () => {
  it('logs adjustments, is idempotent, and cannot go negative', async () => {
    const params = { actorId: 'admin', userId: 'alice', delta: 15, note: 'goodwill', idempotencyKey: 'adj-1' }
    await adjustCredits(db, params)
    await adjustCredits(db, params)
    expect(await getBalance(db, 'alice')).toBe(15)
    await expectCode(
      adjustCredits(db, { ...params, delta: -16, idempotencyKey: 'adj-2' }),
      'negative_balance',
    )
    await expectCode(adjustCredits(db, { ...params, delta: 1.5, idempotencyKey: 'adj-3' }), 'invalid_amount')
    await expectCode(adjustCredits(db, { ...params, userId: 'nobody', idempotencyKey: 'adj-4' }), 'not_found')
  })

  it('keeps the balance equal to the sum of the ledger', async () => {
    const { purchase } = await createPendingPurchase(db, { userId: 'alice', packageId: 'builder' })
    await fulfillPurchase(db, paidSession(purchase.id, { amountTotal: 5500 }))
    const { run } = await reserveRun(db, { userId: 'alice', featureKey: 'premium-workflow', idempotencyKey: 'p', input: 'x' })
    await refundRun(db, run.id, 'failed')
    await reserveRun(db, { userId: 'alice', featureKey: 'strategist', idempotencyKey: 'q', input: 'x' })

    expect(await ledgerMatchesBalance('alice')).toBe(true)
    const wallet = await getWallet(db, 'alice')
    expect(wallet).toMatchObject({ balance: 17, purchased: 20, spent: 3 })
    expect(wallet.ledger).toHaveLength(4)
    expect(wallet.purchases).toHaveLength(1)
  })

  it('only shows a customer their own records', async () => {
    await grant('alice', 10)
    const wallet = await getWallet(db, 'bob')
    expect(wallet.balance).toBe(0)
    expect(wallet.ledger).toHaveLength(0)
  })
})
