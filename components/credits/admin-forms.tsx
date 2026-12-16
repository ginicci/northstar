'use client'

import { useActionState, useRef } from 'react'
import { adjustCustomerCredits, saveFeature, savePackage, type AdminState } from '@/app/actions/admin'
import { field, secondaryButton } from './ui'

function Feedback({ state }: { state: AdminState }) {
  if (!state) return null
  return (
    <p role={state.ok ? 'status' : 'alert'} className={`text-xs ${state.ok ? 'text-primary' : 'text-destructive'}`}>
      {state.message}
    </p>
  )
}

function ActiveToggle({ id, defaultChecked }: { id: string; defaultChecked: boolean }) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm text-foreground">
      <input id={id} name="active" type="checkbox" defaultChecked={defaultChecked} className="h-5 w-5 accent-primary" />
      Available to customers
    </label>
  )
}

export function PackageForm({ pkg }: { pkg: { id: string; name: string; credits: number; priceCents: number; active: boolean } }) {
  const [state, action, pending] = useActionState(savePackage, null)
  return (
    <form action={action} className="flex flex-col gap-4 border border-border p-5">
      <input type="hidden" name="id" value={pkg.id} />
      <div className="flex flex-col gap-2">
        <label htmlFor={`pkg-name-${pkg.id}`} className="text-xs text-muted-foreground">Name</label>
        <input id={`pkg-name-${pkg.id}`} name="name" defaultValue={pkg.name} required maxLength={60} className={field} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={`pkg-credits-${pkg.id}`} className="text-xs text-muted-foreground">Credits</label>
          <input id={`pkg-credits-${pkg.id}`} name="credits" type="number" inputMode="numeric" min={1} max={100000} step={1} defaultValue={pkg.credits} required className={field} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`pkg-price-${pkg.id}`} className="text-xs text-muted-foreground">Price (USD)</label>
          <input id={`pkg-price-${pkg.id}`} name="priceDollars" type="number" inputMode="decimal" min={0.5} step={0.01} defaultValue={(pkg.priceCents / 100).toFixed(2)} required className={field} />
        </div>
      </div>
      <ActiveToggle id={`pkg-active-${pkg.id}`} defaultChecked={pkg.active} />
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButton}>{pending ? 'Saving...' : 'Save package'}</button>
    </form>
  )
}

export function FeatureForm({ feature }: { feature: { key: string; name: string; credits: number; active: boolean } }) {
  const [state, action, pending] = useActionState(saveFeature, null)
  return (
    <form action={action} className="flex flex-col gap-4 border border-border p-5">
      <input type="hidden" name="key" value={feature.key} />
      <p className="text-sm font-medium text-foreground">{feature.name}</p>
      <div className="flex flex-col gap-2">
        <label htmlFor={`feat-${feature.key}`} className="text-xs text-muted-foreground">Credits per run</label>
        <input id={`feat-${feature.key}`} name="credits" type="number" inputMode="numeric" min={1} max={1000} step={1} defaultValue={feature.credits} required className={field} />
      </div>
      <ActiveToggle id={`feat-active-${feature.key}`} defaultChecked={feature.active} />
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButton}>{pending ? 'Saving...' : 'Save cost'}</button>
    </form>
  )
}

export function AdjustForm({ userId, email }: { userId: string; email: string }) {
  const requestId = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action, pending] = useActionState<AdminState, FormData>(async (prev, formData) => {
    requestId.current ??= crypto.randomUUID()
    formData.set('requestId', requestId.current)
    const result = await adjustCustomerCredits(prev, formData)
    requestId.current = null
    if (result?.ok) formRef.current?.reset()
    return result
  }, null)

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={`adj-delta-${userId}`} className="text-xs text-muted-foreground">Amount</label>
          <input id={`adj-delta-${userId}`} name="delta" type="number" inputMode="numeric" step={1} placeholder="+50" required className={field} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`adj-note-${userId}`} className="text-xs text-muted-foreground">Reason</label>
          <input id={`adj-note-${userId}`} name="note" required minLength={3} maxLength={200} placeholder="Goodwill credit" className={field} />
        </div>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButton} aria-label={`Adjust credits for ${email}`}>
        {pending ? 'Applying...' : 'Apply adjustment'}
      </button>
    </form>
  )
}
