type Env = Record<string, string | undefined>

/**
 * The credit system stays dormant until the owner explicitly opts in AND the
 * infrastructure it depends on exists. Any missing piece keeps it off, so the
 * public site is unchanged and no protected operation runs without its store.
 */
export function creditsEnabled(env: Env = process.env) {
  return (
    env.CREDITS_ENABLED === 'true' &&
    Boolean(env.DATABASE_URL) &&
    Boolean(env.BETTER_AUTH_SECRET)
  )
}

/** Live billing is never allowed: only Stripe test-mode keys may create credit checkouts. */
export function stripeTestModeReady(env: Env = process.env) {
  const key = env.STRIPE_SECRET_KEY ?? ''
  const isTestKey = key.startsWith('sk_test_') || key.startsWith('rk_test_')
  return isTestKey && Boolean(env.STRIPE_WEBHOOK_SECRET)
}

/** AI calls use a free, deterministic stand-in unless the owner sets AI_MODE=live. */
export function aiMode(env: Env = process.env): 'stand-in' | 'live' {
  return env.AI_MODE === 'live' ? 'live' : 'stand-in'
}
