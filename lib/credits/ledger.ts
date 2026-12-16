import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import * as schema from '@/lib/db/schema'
import type { LedgerKind, PurchaseStatus } from '@/lib/db/schema'

const {
  aiFeatures,
  aiRuns,
  creditBalances,
  creditLedger,
  creditPackages,
  creditPurchases,
  user,
} = schema

// Accepts both the production node-postgres client and the in-memory test client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<PgQueryResultHKT, typeof schema> | PgDatabase<any, typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export type CreditErrorCode =
  | 'insufficient_credits'
  | 'feature_unavailable'
  | 'package_unavailable'
  | 'negative_balance'
  | 'invalid_amount'
  | 'not_found'
  | 'conflict'

export class CreditError extends Error {
  constructor(
    public code: CreditErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'CreditError'
  }
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; current && depth < 4; depth++) {
    if ((current as { code?: string }).code === '23505') return true
    current = (current as { cause?: unknown }).cause
  }
  return false
}

/** Row-locks the user's balance (creating it at 0) so concurrent writers serialize. */
async function lockBalance(tx: Tx, userId: string) {
  await tx.insert(creditBalances).values({ userId, balance: 0 }).onConflictDoNothing()
  const [row] = await tx
    .select({ balance: creditBalances.balance })
    .from(creditBalances)
    .where(eq(creditBalances.userId, userId))
    .for('update')
  return row.balance
}

interface EntryInput {
  userId: string
  delta: number
  kind: LedgerKind
  idempotencyKey: string
  featureKey?: string
  purchaseId?: string
  runId?: string
  actorId?: string
  note?: string
}

/** The only code path that changes a balance: the cached balance and the ledger move together. */
async function applyEntry(tx: Tx, entry: EntryInput) {
  if (!Number.isInteger(entry.delta) || entry.delta === 0) {
    throw new CreditError('invalid_amount', 'Credit amount must be a non-zero whole number')
  }
  const current = await lockBalance(tx, entry.userId)
  const next = current + entry.delta
  if (next < 0) throw new CreditError('negative_balance', 'Balance cannot go below zero')
  await tx
    .update(creditBalances)
    .set({ balance: next, updatedAt: new Date() })
    .where(eq(creditBalances.userId, entry.userId))
  const [row] = await tx
    .insert(creditLedger)
    .values({ ...entry, balanceAfter: next })
    .returning()
  return row
}

// --- Reads -------------------------------------------------------------------------

export async function getBalance(db: Db, userId: string) {
  const [row] = await db
    .select({ balance: creditBalances.balance })
    .from(creditBalances)
    .where(eq(creditBalances.userId, userId))
  return row?.balance ?? 0
}

export async function getWallet(db: Db, userId: string) {
  const [balance, totals, ledger, purchases] = await Promise.all([
    getBalance(db, userId),
    db
      .select({
        purchased: sql<number>`coalesce(sum(case when ${creditLedger.kind} = 'purchase' then ${creditLedger.delta} else 0 end), 0)::int`,
        spent: sql<number>`coalesce(-sum(case when ${creditLedger.kind} in ('spend', 'refund') then ${creditLedger.delta} else 0 end), 0)::int`,
      })
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId)),
    db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId))
      .orderBy(desc(creditLedger.createdAt))
      .limit(100),
    db
      .select()
      .from(creditPurchases)
      .where(eq(creditPurchases.userId, userId))
      .orderBy(desc(creditPurchases.createdAt))
      .limit(50),
  ])
  return {
    balance,
    purchased: Number(totals[0]?.purchased ?? 0),
    spent: Number(totals[0]?.spent ?? 0),
    ledger,
    purchases,
  }
}

export function listPackages(db: Db, { activeOnly }: { activeOnly: boolean }) {
  return db
    .select()
    .from(creditPackages)
    .where(activeOnly ? eq(creditPackages.active, true) : undefined)
    .orderBy(asc(creditPackages.sortOrder))
}

export function listFeatures(db: Db, { activeOnly }: { activeOnly: boolean }) {
  return db
    .select()
    .from(aiFeatures)
    .where(activeOnly ? eq(aiFeatures.active, true) : undefined)
    .orderBy(asc(aiFeatures.sortOrder))
}

export async function getFeature(db: Db, key: string) {
  const [row] = await db.select().from(aiFeatures).where(eq(aiFeatures.key, key))
  return row ?? null
}

// --- Spending ------------------------------------------------------------------------

export interface ReserveInput {
  userId: string
  featureKey: string
  idempotencyKey: string
  input: string
}

/**
 * Atomically charges the feature's current server-side cost and records a run.
 * Replaying the same idempotency key returns the original run without charging again.
 */
export async function reserveRun(db: Db, params: ReserveInput) {
  const findExisting = async () => {
    const [existing] = await db
      .select()
      .from(aiRuns)
      .where(eq(aiRuns.idempotencyKey, params.idempotencyKey))
    if (!existing) return null
    if (existing.userId !== params.userId || existing.featureKey !== params.featureKey) {
      throw new CreditError('conflict', 'This request was already used')
    }
    return existing
  }

  const existing = await findExisting()
  if (existing) return { run: existing, replayed: true }

  try {
    return await db.transaction(async (tx) => {
      const [feature] = await tx.select().from(aiFeatures).where(eq(aiFeatures.key, params.featureKey))
      if (!feature || !feature.active) {
        throw new CreditError('feature_unavailable', 'This service is not available right now')
      }
      const balance = await lockBalance(tx, params.userId)
      if (balance < feature.credits) {
        throw new CreditError('insufficient_credits', 'Not enough credits for this service')
      }
      const [run] = await tx
        .insert(aiRuns)
        .values({
          userId: params.userId,
          featureKey: feature.key,
          credits: feature.credits,
          idempotencyKey: params.idempotencyKey,
          input: params.input,
        })
        .returning()
      await applyEntry(tx, {
        userId: params.userId,
        delta: -feature.credits,
        kind: 'spend',
        featureKey: feature.key,
        runId: run.id,
        idempotencyKey: `spend:${run.id}`,
      })
      return { run, replayed: false }
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findExisting()
      if (raced) return { run: raced, replayed: true }
    }
    throw error
  }
}

export async function completeRun(db: Db, runId: string, output: string) {
  const [row] = await db
    .update(aiRuns)
    .set({ status: 'succeeded', output, completedAt: new Date() })
    .where(and(eq(aiRuns.id, runId), eq(aiRuns.status, 'reserved')))
    .returning()
  return row ?? null
}

/** Returns credits for a failed run exactly once. */
export async function refundRun(db: Db, runId: string, reason: string) {
  return db.transaction(async (tx) => {
    const [run] = await tx.select().from(aiRuns).where(eq(aiRuns.id, runId)).for('update')
    if (!run || run.status !== 'reserved') return false
    await tx
      .update(aiRuns)
      .set({ status: 'refunded', error: reason.slice(0, 500), completedAt: new Date() })
      .where(eq(aiRuns.id, runId))
    await applyEntry(tx, {
      userId: run.userId,
      delta: run.credits,
      kind: 'refund',
      featureKey: run.featureKey,
      runId: run.id,
      idempotencyKey: `refund:${run.id}`,
    })
    return true
  })
}

// --- Purchases -----------------------------------------------------------------------

export async function createPendingPurchase(db: Db, params: { userId: string; packageId: string }) {
  const [pkg] = await db
    .select()
    .from(creditPackages)
    .where(and(eq(creditPackages.id, params.packageId), eq(creditPackages.active, true)))
  if (!pkg) throw new CreditError('package_unavailable', 'This package is not available')
  const [purchase] = await db
    .insert(creditPurchases)
    .values({
      userId: params.userId,
      packageId: pkg.id,
      credits: pkg.credits,
      amountCents: pkg.priceCents,
      currency: 'usd',
    })
    .returning()
  return { purchase, pkg }
}

export async function attachCheckoutSession(db: Db, purchaseId: string, sessionId: string) {
  await db
    .update(creditPurchases)
    .set({ stripeSessionId: sessionId })
    .where(and(eq(creditPurchases.id, purchaseId), eq(creditPurchases.status, 'pending')))
}

export interface PaidSession {
  purchaseId: string
  sessionId: string
  userId: string | null
  amountTotal: number | null
  currency: string | null
  paymentStatus: string
  livemode: boolean
  paymentIntentId: string | null
}

export type FulfillResult = 'credited' | 'already_credited' | 'not_paid' | 'not_found' | 'flagged_for_review'

/**
 * Credits a purchase only when Stripe's signed session matches the purchase we
 * recorded before checkout: same user, session, amount, currency and test mode.
 * Duplicate or concurrent deliveries credit at most once.
 */
export async function fulfillPurchase(db: Db, session: PaidSession): Promise<FulfillResult> {
  return db.transaction(async (tx) => {
    const [purchase] = await tx
      .select()
      .from(creditPurchases)
      .where(eq(creditPurchases.id, session.purchaseId))
      .for('update')
    if (!purchase) return 'not_found'
    if (purchase.status === 'paid') return 'already_credited'

    const matches =
      session.livemode === false &&
      session.userId === purchase.userId &&
      session.amountTotal === purchase.amountCents &&
      session.currency?.toLowerCase() === purchase.currency &&
      (purchase.stripeSessionId === null || purchase.stripeSessionId === session.sessionId)

    if (!matches) {
      await tx
        .update(creditPurchases)
        .set({ status: 'review' })
        .where(eq(creditPurchases.id, purchase.id))
      return 'flagged_for_review'
    }
    if (session.paymentStatus !== 'paid') return 'not_paid'

    await tx
      .update(creditPurchases)
      .set({
        status: 'paid',
        stripeSessionId: session.sessionId,
        stripePaymentIntentId: session.paymentIntentId,
        completedAt: new Date(),
      })
      .where(eq(creditPurchases.id, purchase.id))
    await applyEntry(tx, {
      userId: purchase.userId,
      delta: purchase.credits,
      kind: 'purchase',
      purchaseId: purchase.id,
      idempotencyKey: `purchase:${purchase.id}`,
    })
    return 'credited'
  })
}

export async function closePurchase(db: Db, purchaseId: string, status: Extract<PurchaseStatus, 'failed' | 'expired'>) {
  await db
    .update(creditPurchases)
    .set({ status, completedAt: new Date() })
    .where(and(eq(creditPurchases.id, purchaseId), eq(creditPurchases.status, 'pending')))
}

export async function getPurchaseForUser(db: Db, userId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(creditPurchases)
    .where(and(eq(creditPurchases.userId, userId), eq(creditPurchases.stripeSessionId, sessionId)))
  return row ?? null
}

// --- Administration -------------------------------------------------------------------

export async function adjustCredits(
  db: Db,
  params: { actorId: string; userId: string; delta: number; note: string; idempotencyKey: string },
) {
  if (!Number.isInteger(params.delta) || params.delta === 0 || Math.abs(params.delta) > 100000) {
    throw new CreditError('invalid_amount', 'Adjustment must be a whole number between -100000 and 100000')
  }
  const key = `adjust:${params.idempotencyKey}`
  const [existing] = await db.select().from(creditLedger).where(eq(creditLedger.idempotencyKey, key))
  if (existing) return existing

  const [target] = await db.select({ id: user.id }).from(user).where(eq(user.id, params.userId))
  if (!target) throw new CreditError('not_found', 'Customer not found')

  try {
    return await db.transaction((tx) =>
      applyEntry(tx, {
        userId: params.userId,
        delta: params.delta,
        kind: 'adjustment',
        actorId: params.actorId,
        note: params.note,
        idempotencyKey: key,
      }),
    )
  } catch (error) {
    if (isUniqueViolation(error)) {
      const [raced] = await db.select().from(creditLedger).where(eq(creditLedger.idempotencyKey, key))
      if (raced) return raced
    }
    throw error
  }
}

export async function updatePackage(
  db: Db,
  id: string,
  values: { name: string; credits: number; priceCents: number; active: boolean },
) {
  const [row] = await db
    .update(creditPackages)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(creditPackages.id, id))
    .returning()
  if (!row) throw new CreditError('not_found', 'Package not found')
  return row
}

export async function updateFeature(db: Db, key: string, values: { credits: number; active: boolean }) {
  const [row] = await db
    .update(aiFeatures)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(aiFeatures.key, key))
    .returning()
  if (!row) throw new CreditError('not_found', 'Feature not found')
  return row
}

export async function findCustomers(db: Db, query: string) {
  const term = query.trim().slice(0, 100)
  const pattern = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt })
    .from(user)
    .where(term ? or(ilike(user.email, pattern), ilike(user.name, pattern)) : undefined)
    .orderBy(desc(user.createdAt))
    .limit(25)
  if (rows.length === 0) return []
  const balances = await db
    .select()
    .from(creditBalances)
    .where(inArray(creditBalances.userId, rows.map((r) => r.id)))
  const byUser = new Map(balances.map((b) => [b.userId, b.balance]))
  return rows.map((r) => ({ ...r, balance: byUser.get(r.id) ?? 0 }))
}

export function recentTransactions(db: Db, limit = 50) {
  return db
    .select({
      id: creditLedger.id,
      delta: creditLedger.delta,
      balanceAfter: creditLedger.balanceAfter,
      kind: creditLedger.kind,
      featureKey: creditLedger.featureKey,
      note: creditLedger.note,
      createdAt: creditLedger.createdAt,
      email: user.email,
    })
    .from(creditLedger)
    .leftJoin(user, eq(user.id, creditLedger.userId))
    .orderBy(desc(creditLedger.createdAt))
    .limit(limit)
}

export async function getRole(db: Db, userId: string) {
  const [row] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId))
  return row?.role ?? null
}
