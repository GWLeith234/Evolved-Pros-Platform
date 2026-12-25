import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ConversionHome } from '@/components/home/ConversionHome'
import { LiveMasthead } from '@/components/live/LiveMasthead'
import { PublicChromeHeader } from '@/components/layout/PublicChromeHeader'
import { PUBLIC_GLOBAL_NAV_LINKS } from './globalNav'
import { promoteMasterSalesSeriesFirst } from '@/lib/academy/masterSalesSeries'

const here = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(here, '../..')
const read = (rel: string) => readFileSync(resolve(webRoot, rel), 'utf8')

describe('live masthead home door', () => {
  it('links the Evolved Pros logo to /', () => {
    const html = renderToStaticMarkup(<LiveMasthead />)
    expect(html).toContain('href="/"')
    expect(html).toContain('aria-label="Evolved Pros Home"')
    expect(html).toContain('logo_horizontal_dark.png')
    const src = read('components/live/LiveMasthead.tsx')
    expect(src).toContain('<Link href="/"')
    expect(src).toContain('aria-label="Evolved Pros Home"')
  })
})

describe('signed-out Academy doors', () => {
  it('sends the conversion home Academy nav to the public catalog', () => {
    const signedOut = renderToStaticMarkup(
      <ConversionHome signedIn={false} episodes={[]} stories={[]} />,
    )
    expect(signedOut).toContain('href="/media/academy"')
    expect(signedOut).not.toContain('href="/login?redirect=%2Facademy"')

    const signedIn = renderToStaticMarkup(
      <ConversionHome signedIn episodes={[]} stories={[]} />,
    )
    expect(signedIn).toContain('href="/academy"')
  })

  it('keeps the public rail Academy tab on /media/academy', () => {
    expect(PUBLIC_GLOBAL_NAV_LINKS.find(link => link.label === 'Academy')?.href).toBe(
      '/media/academy',
    )
  })

  it('puts a signed-out Academy banner on the media hub', () => {
    const portal = read('app/(public)/media/MediaPortalClient.tsx')
    expect(portal).toContain('Evolved Pros Academy')
    expect(portal).toContain('href="/media/academy"')
    expect(portal).not.toContain('\u2014')
    expect(portal).not.toContain('\u2013')
  })
})

describe('Master Sales Series catalog order', () => {
  it('promotes the series ahead of Pillars 1 to 6', () => {
    const ordered = promoteMasterSalesSeriesFirst([
      { slug: 'foundation', pillar_number: 1 },
      { slug: 'identity', pillar_number: 2 },
      { slug: 'master-sales-series', pillar_number: 100 },
      { slug: 'execution', pillar_number: 6 },
    ])
    expect(ordered.map(course => course.slug)).toEqual([
      'master-sales-series',
      'foundation',
      'identity',
      'execution',
    ])
  })

  it('wires that order into the public media academy page before ads', () => {
    const page = read('app/(public)/media/academy/page.tsx')
    const promoteAt = page.indexOf('promoteMasterSalesSeriesFirst')
    const adsAt = page.indexOf('interleaveAds(allCourses')
    expect(promoteAt).toBeGreaterThan(-1)
    expect(adsAt).toBeGreaterThan(promoteAt)
  })
})

describe('signed-in mobile tabs and public chrome', () => {
  it('lists Home, Academy, Fit, Media, Pods in that order', () => {
    const tabs = read('components/layout/BottomTabBar.tsx')
    const labels = [...tabs.matchAll(/label: '([^']+)'/g)].map(match => match[1])
    expect(labels).toEqual(['Home', 'Academy', 'Fit', 'Media', 'Pods'])
    expect(tabs).toContain("href: '/academy'")
    expect(tabs).toContain('match: /^\\/academy/')
  })

  it('adds Home and Academy to the signed-out public chrome header', () => {
    const html = renderToStaticMarkup(<PublicChromeHeader signInHref="/login" />)
    expect(html).toContain('href="/"')
    expect(html).toContain('>Home<')
    expect(html).toContain('href="/media/academy"')
    expect(html).toContain('>Academy<')
    expect(html).not.toContain('\u2014')
    expect(html).not.toContain('\u2013')
  })
})
