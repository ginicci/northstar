import { describe, expect, it, vi } from 'vitest'

vi.mock('ai', () => ({ generateText: vi.fn(() => Promise.reject(new Error('must not be called'))) }))

import { generateText } from 'ai'
import { FEATURES, getFeatureDefinition } from '@/lib/ai/features'
import { runFeature, STAND_IN_NOTICE } from '@/lib/ai/generate'
import { aiMode, creditsEnabled, stripeTestModeReady } from '@/lib/credits/config'

const ready = { CREDITS_ENABLED: 'true', DATABASE_URL: 'postgres://x', BETTER_AUTH_SECRET: 's'.repeat(32) }

describe('feature switch', () => {
  it('is off by default and when any requirement is missing', () => {
    expect(creditsEnabled({})).toBe(false)
    expect(creditsEnabled({ ...ready, CREDITS_ENABLED: 'false' })).toBe(false)
    expect(creditsEnabled({ ...ready, DATABASE_URL: undefined })).toBe(false)
    expect(creditsEnabled({ ...ready, BETTER_AUTH_SECRET: '' })).toBe(false)
    expect(creditsEnabled(ready)).toBe(true)
  })

  it('only allows Stripe test-mode keys with a webhook secret', () => {
    expect(stripeTestModeReady({ STRIPE_SECRET_KEY: 'sk_live_1', STRIPE_WEBHOOK_SECRET: 'whsec' })).toBe(false)
    expect(stripeTestModeReady({ STRIPE_SECRET_KEY: 'sk_test_1' })).toBe(false)
    expect(stripeTestModeReady({ STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_WEBHOOK_SECRET: 'whsec' })).toBe(true)
    expect(stripeTestModeReady({ STRIPE_SECRET_KEY: 'rk_test_1', STRIPE_WEBHOOK_SECRET: 'whsec' })).toBe(true)
  })

  it('uses the free stand-in unless live AI is explicitly chosen', () => {
    expect(aiMode({})).toBe('stand-in')
    expect(aiMode({ AI_MODE: 'yes' })).toBe('stand-in')
    expect(aiMode({ AI_MODE: 'live' })).toBe('live')
  })
})

describe('AI services', () => {
  it('defines the five approved services', () => {
    expect(FEATURES.map((f) => f.name)).toEqual([
      'AI Researcher',
      'AI Strategist',
      'Business Strategy Brief',
      'Advanced Business Analysis',
      'Premium Agent Workflow',
    ])
    expect(getFeatureDefinition('nope')).toBeNull()
  })

  it.each(FEATURES.map((f) => [f.name, f]))('%s returns stand-in output without calling a model', async (_n, feature) => {
    const output = await runFeature(feature, 'Grow a two-person design studio', 'stand-in')
    expect(output.startsWith(STAND_IN_NOTICE)).toBe(true)
    for (const step of feature.steps) expect(output).toContain(`## ${step.title}`)
    expect(output).toContain('Grow a two-person design studio')
    expect(generateText).not.toHaveBeenCalled()
  })

  it('runs workflow steps in order, passing earlier output forward in live mode', async () => {
    const mocked = vi.mocked(generateText)
    mocked.mockReset()
    let call = 0
    mocked.mockImplementation((async () => ({ text: `step ${++call}` })) as never)
    const workflow = getFeatureDefinition('premium-workflow')!
    const output = await runFeature(workflow, 'Coaching program', 'live')
    expect(mocked).toHaveBeenCalledTimes(3)
    const third = mocked.mock.calls[2][0] as { prompt: string }
    expect(third.prompt).toContain('step 1')
    expect(third.prompt).toContain('step 2')
    expect(output).toContain('## Writer')
  })

  it('fails (so credits are refunded) when the model returns nothing', async () => {
    vi.mocked(generateText).mockImplementation((async () => ({ text: '  ' })) as never)
    await expect(runFeature(getFeatureDefinition('researcher')!, 'x', 'live')).rejects.toThrow()
  })
})
