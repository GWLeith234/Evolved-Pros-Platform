import Link from 'next/link'
import { LogoMark } from '@/components/ui/LogoMark'

/**
 * Anonymous public chrome: real EVOLVED PROS wordmark (red mic as the O)
 * plus Home, Academy, and an optional Sign in control. Used on marketing /
 * podcast / pricing so those headers cannot drift back to the EVOLVED
 * interpunct PROS text mark, and so signed-out visitors can reach Home
 * and the public Academy catalog.
 *
 * White wordmark on dark navy. Light parchment surfaces use LogoMark dark
 * in place (ConversionHome, media masthead).
 */
export function PublicChromeHeader({
  homeHref = '/',
  signInHref,
}: {
  homeHref?: string
  signInHref?: string
}) {
  return (
    <header
      className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6"
      style={{ borderBottom: '1px solid var(--topnav-border, rgba(245,240,232,0.06))' }}
    >
      <Link
        href={homeHref}
        aria-label="Evolved Pros home"
        style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}
      >
        <LogoMark variant="light" height={32} alt="" />
      </Link>
      <nav
        aria-label="Public"
        className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3"
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center px-1 font-condensed text-[11px] font-bold uppercase tracking-[0.1em] no-underline sm:px-2"
          style={{ color: 'var(--paper, #F5F0E8)' }}
        >
          Home
        </Link>
        <Link
          href="/media/academy"
          className="inline-flex min-h-11 items-center px-1 font-condensed text-[11px] font-bold uppercase tracking-[0.1em] no-underline sm:px-2"
          style={{ color: 'var(--paper, #F5F0E8)' }}
        >
          Academy
        </Link>
        {signInHref ? (
          <Link
            href={signInHref}
            className="inline-flex items-center min-h-11 rounded px-3 py-2 font-condensed text-[11px] font-bold uppercase tracking-[0.1em] transition-opacity hover:opacity-80 sm:px-4"
            style={{
              color: 'var(--paper, #F5F0E8)',
              border: '1px solid var(--topnav-border, rgba(245,240,232,0.15))',
              textDecoration: 'none',
            }}
          >
            Sign in
          </Link>
        ) : null}
      </nav>
    </header>
  )
}
