import Link from 'next/link'

const links = [
  { label: 'Contact', href: 'mailto:hello@ginicci.com' },
  { label: 'Press', href: 'mailto:press@ginicci.com' },
  { label: 'Privacy', href: '/privacy' },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <span
            className="inline-block h-2 w-2 rounded-full bg-primary"
            aria-hidden="true"
          />
          Ginicci
        </div>

        <p className="text-sm text-muted-foreground">
          © {new Date().getFullYear()} Ginicci. Built for meaningful growth.
        </p>

        <nav aria-label="Footer" className="flex items-center gap-6 font-mono text-xs uppercase tracking-[0.15em] text-muted-foreground">
          {links.map((link) => (
            <Link key={link.label} href={link.href} className="inline-flex min-h-11 items-center transition-colors hover:text-foreground">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
