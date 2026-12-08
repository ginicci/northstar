'use client'

import { useActionState } from 'react'
import { createCheckoutSession, type CheckoutState } from '@/app/actions/stripe'

const initialState: CheckoutState = { error: null }

export function PlanCheckoutButton({
  productId,
  planId,
  label,
  price,
}: {
  productId: string
  planId: string
  label: string
  price: string
}) {
  const [state, formAction, pending] = useActionState(createCheckoutSession, initialState)

  return (
    <form action={formAction} className="flex flex-col">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="planId" value={planId} />
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="group flex min-h-11 w-full touch-manipulation flex-col border border-border px-4 py-4 text-left transition-colors hover:border-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-70"
      >
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="mt-2 text-sm font-medium text-primary">{price}</span>
        <span className="mt-3 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
          {pending ? 'Opening checkout…' : 'Purchase →'}
        </span>
      </button>
      <p role="alert" aria-live="polite" className="text-xs leading-relaxed text-destructive empty:hidden">
        {state.error ? <span className="mt-2 block">{state.error}</span> : null}
      </p>
    </form>
  )
}
