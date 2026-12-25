import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  GLOBAL_NAV_CTA,
  GLOBAL_NAV_LINKS,
  PUBLIC_ACADEMY_HREF,
  PUBLIC_GLOBAL_NAV_LINKS,
  isGlobalNavCurrent,
} from './globalNav'

const here = dirname(fileURLToPath(import.meta.url))
const read = (rel: string) => readFileSync(resolve(here, rel), 'utf8')

describe('global nav on the public sections', () => {
  it('carries all seven platform destinations', () => {
    expect(GLOBAL_NAV_LINKS.map(l => l.href)).toEqual([
      '/home',
      '/community',
      '/academy',
      '/live',
      '/podcast',
      '/media',
      '/fit',
    ])
  })

  it('agrees with TopNav, so the public rail and the member shell say the same thing', () => {
    const topNav = read('../../components/layout/TopNav.tsx')
    for (const link of GLOBAL_NAV_LINKS) {
      expect(topNav, link.href).toContain(`href: '${link.href}'`)
    }
  })

  it('sends signed-out public rail Academy to the public catalog, not /academy', () => {
    expect(PUBLIC_ACADEMY_HREF).toBe('/media/academy')
    expect(PUBLIC_GLOBAL_NAV_LINKS.find(l => l.label === 'Academy')?.href).toBe('/media/academy')
    expect(GLOBAL_NAV_LINKS.find(l => l.label === 'Academy')?.href).toBe('/academy')
    const nav = read('../../components/layout/PublicGlobalNav.tsx')
    expect(nav).toContain('PUBLIC_GLOBAL_NAV_LINKS')
    expect(nav).not.toContain("href: '/academy'")
  })

  it('points its single CTA at Community signup, never at /join or /pricing', () => {
    expect(GLOBAL_NAV_CTA.href).toBe('/signup?tier=community&source=global_nav')
    expect(GLOBAL_NAV_CTA.label).toBe('Join free')
  })

  it('marks the section the visitor is already in, including child routes', () => {
    expect(isGlobalNavCurrent('/media', '/media')).toBe(true)
    expect(isGlobalNavCurrent('/media', '/media/accountability/a-story')).toBe(true)
    expect(isGlobalNavCurrent('/media', '/media/academy')).toBe(false)
    expect(isGlobalNavCurrent('/media/academy', '/media/academy')).toBe(true)
    expect(isGlobalNavCurrent('/media', '/mediation')).toBe(false)
    expect(isGlobalNavCurrent('/fit', '/media')).toBe(false)
    expect(isGlobalNavCurrent('/home', '/')).toBe(false)
    expect(isGlobalNavCurrent('/home', '')).toBe(false)
  })

  // SPRINT M - /media, /fit and /live each replaced the app shell with a lone
  // "Back to platform" link, so three of the seven destinations were dead ends.
  it('is mounted on all three public sections that drop the app shell', () => {
    const media = read('../../components/media/Masthead.tsx')
    const fit = read('../../components/fit/FitMasthead.tsx')
    const live = read('../../app/live/page.tsx')

    expect(media).toContain('<PublicGlobalNav current="/media" />')
    expect(fit).toContain('<PublicGlobalNav current="/fit" />')
    // /live is a fixed-dark studio shell, so the rail has to be pinned dark.
    expect(live).toContain('<PublicGlobalNav current="/live" tone="dark" />')
  })

  it('stays out of the client bundle and off the session', () => {
    // Comments stripped: the file explains what it deliberately does not do.
    const nav = read('../../components/layout/PublicGlobalNav.tsx')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    // A session read here would make all three sections dynamic and cost the
    // anonymous-crawler rendering these pages exist for.
    expect(nav).not.toContain("'use client'")
    expect(nav).not.toContain('usePathname')
    expect(nav).not.toMatch(/supabase|getUser|resolveCurrentUser/)
    expect(nav).toContain('<GlobalNavList>')
    expect(nav).toContain('LogoMark')
    expect(nav).not.toContain('#60A5FA')
    const logo = read('../../components/ui/LogoMark.tsx')
    expect(logo).toContain('/logo_horizontal_dark.png')
    expect(logo).toContain('/logo_horizontal_navy.png')
    const scroller = read('../../components/layout/GlobalNavList.tsx')
    expect(scroller).toContain("'use client'")
    expect(scroller).toContain('scrollTo')
    expect(scroller).toContain('[aria-current="page"]')
    expect(scroller).toContain('firstWouldHide')
  })

  it('keeps the public rail sticky and starts the mobile scroller to the right of the logo', () => {
    const css = read('../../app/globals.css')
    expect(css).toMatch(/\.ep-global-nav \{[\s\S]*position: sticky;/)
    expect(css).toMatch(/\.ep-global-nav \{[\s\S]*top: 0;/)
    expect(css).toMatch(/\.ep-global-nav \{[\s\S]*z-index: 40;/)
    expect(css).toMatch(/html \{[\s\S]*overflow-x: clip;/)
    expect(css).toMatch(/body \{[\s\S]*overflow-x: clip;/)
    expect(css).toMatch(/\.ep-global-nav-list \{[\s\S]*flex: 1 1 auto;/)
    expect(css).toMatch(/\.ep-global-nav-logo \{[\s\S]*z-index: 2;/)
  })
})
