import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loginHrefFor } from '@/lib/auth/gatedIntent'
import {
  MASTER_SALES_SERIES_PATH,
  MASTER_SALES_SERIES_SLUG,
  MASTER_SALES_PILLAR_NUMBER,
  MSS_MEDIA_CARD_BADGE,
  MSS_MEDIA_LOCK_PHRASE,
  MSS_MEDIA_SERIES_LABEL,
  MSS_MOBILE_PROGRESS_LABEL,
  MSS_MOBILE_PROGRESS_META,
  isMasterSalesSeriesCourse,
  mediaAcademyCourseBadge,
  mediaAcademyCourseKicker,
  mediaAcademyLockCopy,
  mediaAcademyPreviewFallback,
  mediaAcademyPreviewHeader,
  mediaAcademyUnlockHref,
} from './masterSalesSeries'

const here = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(here, '../..')
const read = (rel: string) => readFileSync(resolve(webRoot, rel), 'utf8')

const mss = { slug: MASTER_SALES_SERIES_SLUG, pillarNumber: MASTER_SALES_PILLAR_NUMBER }
const foundation = { slug: 'foundation', pillarNumber: 1, pillarLabel: 'Foundation' }

describe('Master Sales Series media academy labels and links', () => {
  it('treats the series slug or pillar 100 as Master Sales Series', () => {
    expect(isMasterSalesSeriesCourse({ slug: MASTER_SALES_SERIES_SLUG })).toBe(true)
    expect(isMasterSalesSeriesCourse({ pillarNumber: MASTER_SALES_PILLAR_NUMBER })).toBe(true)
    expect(isMasterSalesSeriesCourse({ slug: 'foundation', pillarNumber: 1 })).toBe(false)
    expect(isMasterSalesSeriesCourse({ slug: null, pillarNumber: null })).toBe(false)
  })

  it('labels the free lesson preview as Academy Series instead of General Pillar', () => {
    expect(mediaAcademyPreviewHeader({ ...mss, pillarLabel: 'General' })).toBe(
      'Academy Preview · Academy Series',
    )
    expect(mediaAcademyPreviewHeader({ ...mss, pillarLabel: 'General' })).not.toContain('General Pillar')
    expect(mediaAcademyPreviewHeader({ ...foundation })).toBe('Academy Preview · Foundation Pillar')
    expect(MSS_MEDIA_SERIES_LABEL).toBe('Academy Series')
  })

  it('sends the preview CTA to the series path and names the Master Sales Series', () => {
    expect(mediaAcademyUnlockHref(mss)).toBe('#mss-module1-optin')
    expect(mediaAcademyUnlockHref({ ...mss, signedIn: true })).toBe(MASTER_SALES_SERIES_PATH)
    expect(mediaAcademyUnlockHref(foundation)).toBe('/signup?tier=community&source=media_academy')
    expect(mediaAcademyLockCopy({ ...mss, pillarLabel: 'General' })).toContain(MSS_MEDIA_LOCK_PHRASE)
    expect(mediaAcademyLockCopy({ ...mss, pillarLabel: 'General' })).not.toContain('General pillar')
    expect(mediaAcademyLockCopy({ ...foundation })).toContain('in the Foundation pillar')
    expect(mediaAcademyPreviewFallback({ ...mss, pillarLabel: 'General' })).toContain(
      'Master Sales Series',
    )
    expect(mediaAcademyPreviewFallback({ ...mss, pillarLabel: 'General' })).not.toContain(
      'General pillar',
    )
  })

  it('redirects signed-out visitors from the series path to login with the encoded return', () => {
    expect(loginHrefFor(MASTER_SALES_SERIES_PATH)).toBe(
      '/login?redirect=%2Facademy%2Fmaster-sales-series',
    )
  })

  it('labels the course grid card Academy Series and Module 1 free', () => {
    expect(
      mediaAcademyCourseKicker({ ...mss, pillarLabel: 'General', lessonCount: 43 }),
    ).toBe('Academy Series · 43 lessons')
    expect(mediaAcademyCourseBadge(mss)).toBe(MSS_MEDIA_CARD_BADGE)
    expect(mediaAcademyCourseBadge(mss)).toBe('Module 1 free')
    expect(
      mediaAcademyCourseKicker({ ...foundation, lessonCount: 8 }),
    ).toBe('Foundation · 8 lessons')
    expect(mediaAcademyCourseBadge(foundation)).toBe('🔒 Members only')
  })

  it('wires the public media academy page to the series labels, CTA, and card link', () => {
    const page = read('app/(public)/media/academy/page.tsx')
    expect(page).toContain('mediaAcademyPreviewHeader')
    expect(page).toContain('mediaAcademyLockCopy')
    expect(page).toContain('mediaAcademyUnlockHref')
    expect(page).toContain('mediaAcademySeriesCardHref')
    expect(page).toContain('MssModule1Optin')
    const optin = read('components/academy/MssModule1Optin.tsx')
    expect(optin).toContain('id="mss-module1-optin"')
    expect(page).toContain("c.slug")
    expect(page).toContain('mediaAcademyCourseKicker')
    expect(page).toContain('mediaAcademyCourseBadge')
    expect(page).toContain('<Link')
    expect(page).toContain('promoteMasterSalesSeriesFirst')
    expect(page).not.toContain('General Pillar')
    expect(page).not.toContain('in the General pillar')
  })
})

describe('Master Sales Series mobile academy progress drawer', () => {
  it('accepts showMasterSales and renders a 44px series link without opening the drawer', () => {
    const drawer = read('components/academy/AcademyMobileProgress.tsx')
    expect(drawer).toContain('showMasterSales?: boolean')
    expect(drawer).toContain('showMasterSales = false')
    expect(drawer).toContain('MASTER_SALES_SERIES_PATH')
    expect(drawer).toContain('MSS_MOBILE_PROGRESS_LABEL')
    expect(drawer).toContain('MSS_MOBILE_PROGRESS_META')
    expect(drawer).toContain('ep-touch-target')
    expect(drawer).toContain('minHeight: 44')
    expect(MSS_MOBILE_PROGRESS_LABEL).toBe('Master Sales Series')
    expect(MSS_MOBILE_PROGRESS_META).toBe('Module 1 free')
    const shortcutAt = drawer.indexOf('{showMasterSales ? (')
    const openAt = drawer.indexOf('{open && (')
    expect(shortcutAt).toBeGreaterThan(-1)
    expect(openAt).toBeGreaterThan(shortcutAt)
  })

  it('passes showMasterSalesCard into AcademyMobileProgress on the member academy page', () => {
    const academy = read('app/(member)/academy/page.tsx')
    expect(academy).toContain('showMasterSales={showMasterSalesCard}')
    expect(academy).toContain('showMasterSalesCard')
  })
})
