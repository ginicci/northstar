import Link from 'next/link'
import { getBalance } from '@/lib/credits/ledger'
import { db } from '@/lib/db'
import { getAdmin, getCurrentUser } from '@/lib/session'
import { SignOutButton } from './sign-out-button'
import { pluralCredits } from './ui'

const links = [
  { href: '/services', label: 'Services' },
  { href: '/credits', label: 'Buy credits' },
  { href: '/account/credits', label: 'Wallet' },
]

export async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  const [balance, admin] = user ? await Promise.all([getBalance(db, user.id), getAdmin()]) : [0, null]

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
            Ginicci
          </Link>
          {user ? (
            <Link
              href="/account/credits"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 font-mono text-sm text-foreground transition-colors hover:border-primary"
            >
              <span className="text-primary">{balance.toLocaleString('en-US')}</span>
              <span className="text-muted-foreground">{balance === 1 ? 'credit' : 'credits'}</span>
              <span className="sr-only">{`Your balance: ${pluralCredits(balance)}`}</span>
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm text-foreground hover:border-primary"
            >
              Sign in
            </Link>
          )}
        </div>
        <nav aria-label="Credits" className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-3 pb-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
          {admin ? (
            <Link
              href="/admin"
              className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Admin
            </Link>
          ) : null}
          {user ? <SignOutButton /> : null}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10 md:pt-16">{children}</main>
    </div>
  )
}
