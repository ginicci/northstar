import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy — Ginicci',
  description: 'How Ginicci handles information when you visit the site or purchase Northstar.',
}

const sections = [
  {
    title: 'What we collect',
    body: 'We collect anonymous, aggregated usage analytics to understand how the site is used. When you purchase Northstar, payment and billing details are collected and processed by Stripe; Ginicci never sees or stores your full card number.',
  },
  {
    title: 'How we use it',
    body: 'We use purchase details to deliver your product, send receipts and onboarding steps, and provide support. Analytics help us improve the site. We do not sell your personal information.',
  },
  {
    title: 'Service providers',
    body: 'We rely on Vercel for hosting and analytics and Stripe for payments. Each processes data under its own privacy policy and only as needed to provide its service.',
  },
  {
    title: 'Your choices',
    body: 'You can ask us to access, correct, or delete the personal information we hold about you at any time by emailing hello@ginicci.com.',
  },
]

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20 md:py-28">
      <Link href="/" className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground">
        ← Back to Ginicci
      </Link>
      <h1 className="mt-8 text-balance text-4xl font-light tracking-tight md:text-5xl">Privacy</h1>
      <p className="mt-6 text-pretty text-lg leading-relaxed text-muted-foreground">
        Ginicci respects your privacy. This page explains what information we collect and how we use it.
      </p>
      <div className="mt-12 flex flex-col divide-y divide-border border-y border-border">
        {sections.map((section) => (
          <section key={section.title} className="py-8">
            <h2 className="text-xl font-semibold tracking-tight">{section.title}</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
      <p className="mt-10 text-sm leading-relaxed text-muted-foreground">
        Questions? Email{' '}
        <a href="mailto:hello@ginicci.com" className="text-primary underline underline-offset-4">hello@ginicci.com</a>.
      </p>
    </main>
  )
}
