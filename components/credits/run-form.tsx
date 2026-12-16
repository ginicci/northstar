'use client'

import { useActionState, useRef } from 'react'
import Link from 'next/link'
import { runAiFeature, type RunState } from '@/app/actions/ai'
import { field, pluralCredits, primaryButton, secondaryButton } from './ui'

interface RunFormProps {
  featureKey: string
  inputLabel: string
  placeholder: string
  cost: number
  initialBalance: number
}

export function RunForm({ featureKey, inputLabel, placeholder, cost, initialBalance }: RunFormProps) {
  // One id per logical request: a retry after a dropped connection reuses it, so it is never charged twice.
  const requestId = useRef<string | null>(null)
  const [state, formAction, pending] = useActionState<RunState, FormData>(async (prev, formData) => {
    requestId.current ??= crypto.randomUUID()
    formData.set('requestId', requestId.current)
    const result = await runAiFeature(prev, formData)
    if (result.status !== 'pending') requestId.current = null
    return result
  }, { status: 'idle' })

  const balance =
    (state.status === 'success' || state.status === 'error') && typeof state.balance === 'number'
      ? state.balance
      : initialBalance
  const short = balance < cost

  return (
    <div className="flex flex-col gap-8">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="featureKey" value={featureKey} />
        <label htmlFor="service-input" className="text-sm text-foreground">{inputLabel}</label>
        <textarea
          id="service-input"
          name="input"
          required
          minLength={10}
          maxLength={4000}
          rows={6}
          placeholder={placeholder}
          aria-describedby="service-cost"
          className={`${field} py-3 leading-relaxed`}
        />
        <p id="service-cost" className="flex flex-wrap justify-between gap-2 font-mono text-xs text-muted-foreground">
          <span>{`Costs ${pluralCredits(cost)}`}</span>
          <span>{`Balance ${pluralCredits(balance)}`}</span>
        </p>
        {short ? (
          <div className="flex flex-col gap-3 border border-border p-4">
            <p className="text-sm text-muted-foreground">{`You need ${pluralCredits(cost - balance)} more to run this.`}</p>
            <Link href="/credits" className={secondaryButton}>Buy credits</Link>
          </div>
        ) : (
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? 'Working...' : `Run for ${pluralCredits(cost)}`}
          </button>
        )}
      </form>

      <div aria-live="polite" className="flex flex-col gap-4">
        {state.status === 'error' || state.status === 'pending' ? (
          <p role={state.status === 'error' ? 'alert' : 'status'} className="border border-border p-4 text-sm text-foreground">
            {state.message}
          </p>
        ) : null}
        {state.status === 'success' ? (
          <section aria-labelledby="result-heading" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="result-heading" className="text-lg font-medium">Result</h2>
              <span className="font-mono text-xs text-muted-foreground">
                {state.replayed ? 'Already charged — no new charge' : `Charged ${pluralCredits(state.charged)}`}
              </span>
            </div>
            <div className="whitespace-pre-wrap break-words border border-border bg-card p-5 text-sm leading-relaxed text-card-foreground">
              {state.output}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
