import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '../..')

function src(rel: string) {
  return readFileSync(resolve(root, rel), 'utf8')
}

const CHROME_FILES = [
  'app/(public)/podcast/layout.tsx',
  'app/welcome/page.tsx',
  'components/layout/SessionOptionalShell.tsx',
  'components/layout/PublicChromeHeader.tsx',
  'components/layout/TopNav.tsx',
  'components/home/ConversionHome.tsx',
  'components/fit/FitMasthead.tsx',
  'components/podcast/PodcastMasthead.tsx',
  'components/academy/AcademyMasthead.tsx',
]

describe('public chrome wordmark', () => {
  it('uses the real lockup, never the EVOLVED interpunct PROS text mark', () => {
    const header = src('components/layout/PublicChromeHeader.tsx')
    expect(header).toContain('LogoMark')
    expect(header).toContain('variant="light"')

    for (const file of CHROME_FILES) {
      const text = src(file)
      expect(text, file).not.toMatch(/EVOLVED\s*<span[\s\S]*?·[\s\S]*?PROS/)
      expect(text, file).not.toContain('EVOLVED·PROS')
    }
  })

  it('lets Media home use the theme-swapped lockup PNG pair', () => {
    const masthead = src('components/media/Masthead.tsx')
    expect(masthead).toContain('MEDIA_LOCKUP_DARK')
    expect(masthead).toContain('MEDIA_LOCKUP_LIGHT')
    expect(masthead).toContain('ep-media-masthead-logo--on-dark')
    expect(masthead).not.toContain('EpWordmarkMark')
    expect(masthead).not.toContain('MEDIA_MEGAPHONE_DISC')
    expect(masthead).not.toMatch(/Abril Fatface|Playfair Display|font-abril/)
  })

  it('keeps podcast, pricing, and welcome on the shared chrome header', () => {
    expect(src('app/(public)/podcast/layout.tsx')).toContain('<PublicChromeHeader')
    expect(src('components/layout/SessionOptionalShell.tsx')).toContain('<PublicChromeHeader')
    expect(src('app/welcome/page.tsx')).toContain('<PublicChromeHeader')
  })

  it('gives signed-out podcast and pricing headers Home and Academy doors', () => {
    const header = src('components/layout/PublicChromeHeader.tsx')
    expect(header).toContain('href="/"')
    expect(header).toContain('Home')
    expect(header).toContain('href="/media/academy"')
    expect(header).toContain('Academy')
    expect(header).not.toContain('\u2014')
    expect(header).not.toContain('\u2013')
  })

  it('keeps member TopNav and conversion home on LogoMark', () => {
    expect(src('components/layout/TopNav.tsx')).toContain('<LogoMark')
    expect(src('components/home/ConversionHome.tsx')).toContain('<LogoMark')
  })

  it('keeps the more drawer on EpWordmark, never a circle mark', () => {
    const drawer = src('components/layout/MoreDrawer.tsx')
    expect(drawer).toContain('<EpWordmark')
    expect(drawer).not.toMatch(/logo_circle/)
    expect(drawer).not.toContain('LogoMark')
  })
})
