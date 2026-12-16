'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { eyebrow, field, primaryButton } from './ui'

export function AuthForm({ mode, next }: { mode: 'sign-in' | 'sign-up'; next: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === 'sign-up'
  const query = next === '/account/credits' ? '' : `?next=${encodeURIComponent(next)}`

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email'))
    const password = String(data.get('password'))
    setError(null)
    setLoading(true)
    const { error } = isSignUp
      ? await authClient.signUp.email({ email, password, name: String(data.get('name')) })
      : await authClient.signIn.email({ email, password })
    setLoading(false)
    if (error) {
      setError(isSignUp ? 'We could not create that account. Check your details and try again.' : 'That email and password did not match.')
      return
    }
    router.push(next)
    router.refresh()
  }

  return (
    <main className="flex min-h-dvh items-center px-5 py-12">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-8">
        <Link href="/" className="flex min-h-11 items-center gap-2 self-start text-lg font-semibold tracking-tight">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
          Ginicci
        </Link>
        <div className="flex flex-col gap-3">
          <p className={eyebrow}>{isSignUp ? '[ create account ]' : '[ sign in ]'}</p>
          <h1 className="text-balance text-3xl font-light tracking-tight">
            {isSignUp ? 'Start with Ginicci credits.' : 'Welcome back.'}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {isSignUp
              ? 'Your account holds your credit balance and history.'
              : 'Sign in to see your balance and use AI services.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {isSignUp ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="name" className="text-sm text-foreground">Name</label>
              <input id="name" name="name" required maxLength={80} autoComplete="name" className={field} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className="text-sm text-foreground">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className={field} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="password" className="text-sm text-foreground">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              aria-describedby={isSignUp ? 'password-hint' : undefined}
              className={field}
            />
            {isSignUp ? (
              <p id="password-hint" className="text-xs text-muted-foreground">At least 8 characters.</p>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          ) : null}
          <button type="submit" disabled={loading} className={primaryButton}>
            {loading ? 'Please wait...' : isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
          <Link
            href={`${isSignUp ? '/sign-in' : '/sign-up'}${query}`}
            className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline"
          >
            {isSignUp ? 'Sign in' : 'Create one'}
          </Link>
        </p>
      </div>
    </main>
  )
}
