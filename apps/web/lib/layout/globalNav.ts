/**
 * Global platform nav model (SPRINT M).
 *
 * /media, /fit and /live each replaced the app shell with a single "Back to
 * platform" link, so three of the seven nav destinations were cul-de-sacs: a
 * reader who landed on an article from search had one door, and it was the one
 * marked exit. This is the persistent rail those three sections mount instead.
 *
 * Deliberately session-blind. All three sections are ISR/statically rendered
 * for anonymous crawlers; reading the session here would force them dynamic.
 * Signed-out Academy on this public rail lands on /media/academy, the public
 * catalog. Signed-in member chrome keeps /academy.
 *
 * Extracted from the component for the same reason as lib/layout/publicFooter:
 * vitest only collects lib/**, and the label/href contract is the part worth a
 * regression test.
 *
 * DEPENDENCY-FREE ON PURPOSE - imports nothing.
 */

export interface GlobalNavLink {
  /** Exact visible label. */
  label: string
  href: string
}

/**
 * The seven platform destinations, in TopNav order. Keep this in step with
 * NAV_ITEMS in components/layout/TopNav.tsx - same seven, same order, so the
 * public sections and the member shell agree on what the platform contains.
 */
export const GLOBAL_NAV_LINKS: readonly GlobalNavLink[] = [
  { label: 'Home', href: '/home' },
  { label: 'Community', href: '/community' },
  { label: 'Academy', href: '/academy' },
  { label: 'LIVE', href: '/live' },
  { label: 'Podcast', href: '/podcast' },
  { label: 'Media', href: '/media' },
  { label: 'Fit', href: '/fit' },
]

/** Public catalog door for signed-out Academy. Never /academy (login wall). */
export const PUBLIC_ACADEMY_HREF = '/media/academy' as const

/**
 * Public rail hrefs. Academy is the public catalog so a signed-out visitor
 * is not bounced to /login. Member TopNav keeps GLOBAL_NAV_LINKS /academy.
 */
export const PUBLIC_GLOBAL_NAV_LINKS: readonly GlobalNavLink[] = GLOBAL_NAV_LINKS.map(link =>
  link.label === 'Academy' ? { ...link, href: PUBLIC_ACADEMY_HREF } : link,
)

/** The single CTA on the rail. Direct Community signup, never /join or /pricing. */
export const GLOBAL_NAV_CTA: GlobalNavLink = {
  label: 'Join free',
  href: '/signup?tier=community&source=global_nav',
}

/**
 * Which rail entry is the section the visitor is already in. Exact match, or a
 * child route of it (/media/strategy/foo is still Media). `/` matches nothing.
 */
export function isGlobalNavCurrent(href: string, pathname: string): boolean {
  if (!pathname || pathname === '/') return false
  if (href === '/media') {
    if (pathname === PUBLIC_ACADEMY_HREF || pathname.startsWith(`${PUBLIC_ACADEMY_HREF}/`)) {
      return false
    }
  }
  if (href === PUBLIC_ACADEMY_HREF || href === '/academy') {
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`) ||
      pathname === PUBLIC_ACADEMY_HREF ||
      pathname.startsWith(`${PUBLIC_ACADEMY_HREF}/`) ||
      pathname === '/academy' ||
      pathname.startsWith('/academy/')
    )
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}
