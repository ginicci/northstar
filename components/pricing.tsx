import { PlanCheckoutButton } from '@/components/plan-checkout-button'
import { formatPrice, PRODUCTS } from '@/lib/products'

export function Pricing() {
  return (
    <section id="products" className="border-t border-border py-28 md:py-36">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mb-14 max-w-2xl">
          <p className="mb-5 font-mono text-xs uppercase tracking-[0.28em] text-primary">[ northstar ]</p>
          <h2 className="text-balance text-3xl font-light tracking-tight md:text-5xl">Your direction, made clearer.</h2>
          <p className="mt-6 text-pretty text-lg font-light leading-relaxed text-muted-foreground">Northstar is the first product from Ginicci — a clear, considered way to turn ambition into focused, repeatable progress.</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          {PRODUCTS.map((product) => (
            <article key={product.id} className="flex flex-col border border-border bg-card p-7 md:p-9">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{product.eyebrow}</p>
              <h3 className="mt-6 text-2xl font-light tracking-tight">{product.name}</h3>
              <p className="mt-4 min-h-14 text-sm leading-6 text-muted-foreground">{product.description}</p>
              <div className="mt-9 grid gap-2 border-t border-border pt-5 sm:grid-cols-3">
                {product.plans.map((plan) => (
                  <PlanCheckoutButton
                    key={plan.id}
                    productId={product.id}
                    planId={plan.id}
                    label={plan.label}
                    price={formatPrice(plan.priceInCents, plan.interval)}
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
