import Link from 'next/link'
import { eyebrow, secondaryButton } from './ui'

export function CreditsDisabled() {
  return (
    <main className="flex min-h-dvh items-center px-5">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <p className={eyebrow}>[ credits ]</p>
        <h1 className="text-balance text-3xl font-light tracking-tight">Ginicci credits are not open yet.</h1>
        <p className="text-pretty leading-relaxed text-muted-foreground">
          {"We're preparing our AI services. Check back soon, or get in touch if you'd like early access."}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/" className={secondaryButton}>
            Back to Ginicci
          </Link>
          <Link href="/#contact" className={secondaryButton}>
            Contact us
          </Link>
        </div>
      </div>
    </main>
  )
}
