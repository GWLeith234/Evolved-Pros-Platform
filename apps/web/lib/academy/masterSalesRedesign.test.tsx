import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MssCurriculumAccordion } from '@/components/academy/MssCurriculumAccordion'
import { MssHero } from '@/components/academy/MssHero'
import { MssVipBanner } from '@/components/academy/MssVipBanner'
import { MasterSalesAudioPlayer } from '@/components/academy/MasterSalesAudioPlayer'
import { MasterSalesBridgeCard } from '@/components/academy/MasterSalesBridgeCard'
import {
  MSS_CATALOG,
  formatCourseDuration,
  mssCatalogTotalSeconds,
  mssContinueTarget,
  mssLessonHref,
  type MssLessonView,
} from './masterSalesSeries'

const here = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(here, '../..')
const read = (rel: string) => readFileSync(resolve(webRoot, rel), 'utf8')

function views(lockedFrom = 12): MssLessonView[] {
  return MSS_CATALOG.map(item => ({
    id: item.slug,
    slug: item.slug,
    title: item.title,
    moduleNumber: item.moduleNumber,
    moduleSlug: item.moduleSlug,
    lessonNumber: item.lessonNumber,
    durationSeconds: item.durationSeconds,
    requiredTier: item.requiredTier,
    isLocked: item.lessonNumber >= lockedFrom,
    completedAt: item.lessonNumber === 1 ? '2026-12-01T00:00:00.000Z' : null,
    href: mssLessonHref(item.moduleSlug, item.slug),
  }))
}

describe('Master Sales Series redesign helpers', () => {
  it('formats the live catalog duration as 13h 10m Total', () => {
    expect(mssCatalogTotalSeconds()).toBe(47429)
    expect(formatCourseDuration(47429)).toBe('13h 10m Total')
  })

  it('starts Module 1 free, then continues the next open lesson', () => {
    const fresh = views().map(lesson => ({ ...lesson, completedAt: null }))
    expect(mssContinueTarget(fresh)?.started).toBe(false)
    expect(mssContinueTarget(fresh)?.href).toBe('/academy/master-sales-series/module-1/lesson-01')
    const started = views()
    expect(mssContinueTarget(started)?.started).toBe(true)
    expect(mssContinueTarget(started)?.lessonNumber).toBe(2)
  })
})

describe('Master Sales Series overview redesign', () => {
  it('renders the navy hero without pricing copy or the old summary blocks', () => {
    const html = renderToStaticMarkup(<MssHero lessons={views()} unpublished={false} />)
    expect(html).toContain('MASTER SALES SERIES')
    expect(html).toContain('ACADEMY SERIES · AUDIO COURSE')
    expect(html).toContain('academy-lockup-dark.png')
    expect(html).toContain('george-stage-blue-jacket.jpg')
    expect(html).toContain('5 Modules')
    expect(html).toContain('43 Lessons')
    expect(html).toContain('13h 10m Total')
    expect(html).toContain('Module 1 Free')
    expect(html).toContain('CONTINUE LESSON 02')
    expect(html).toContain('PREVIEW LESSON 1')
    expect(html).not.toContain('$99')
    expect(html).not.toContain('Compare access')
    expect(html).not.toContain('Five modules')
  })

  it('collapses Modules 2 to 5 for Community and uses a muted VIP pill', () => {
    const html = renderToStaticMarkup(
      <MssCurriculumAccordion lessons={views()} paidAccess={false} />,
    )
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('The Perfect Sales Day')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('VIP')
    expect(html).not.toContain('Locked')
    expect(html).toContain('mss-lesson-dur')
    expect(html).toContain('01')
  })

  it('shows one VIP banner for Community and hides it for paid access', () => {
    const shown = renderToStaticMarkup(<MssVipBanner hidden={false} />)
    expect(shown).toContain('$99 USD/mo')
    expect(shown).toContain('$849 USD/mo')
    expect(shown).toContain('Unlock VIP Access')
    expect(shown).toContain('href="/pricing"')
    expect(renderToStaticMarkup(<MssVipBanner hidden />)).toBe('')
  })

  it('keeps the team card compact and drops the overview worksheets placeholder', () => {
    const overview = read('app/(member)/academy/master-sales-series/page.tsx')
    expect(overview).toContain('MssHero')
    expect(overview).toContain('MssCurriculumAccordion')
    expect(overview).toContain('MssVipBanner')
    expect(overview).toContain('MasterSalesBridgeCard')
    expect(overview).not.toContain('Worksheets will appear here')
    expect(overview).not.toContain('Compare access')
    expect(overview).not.toContain('mss-lock')
    const css = read('app/globals.css')
    expect(css).toContain('.mss-page h1')
    expect(css).toContain('font-size: 62px')
    expect(css).toContain('max-width: 340px')
    const card = renderToStaticMarkup(
      <MasterSalesBridgeCard defaultName="A" defaultEmail="a@example.com" sourcePlacement="series-overview" />,
    )
    expect(card).toContain('Running a sales team or agency?')
  })
})

describe('Master Sales Series lesson redesign', () => {
  it('renders custom player controls, scrub slider, and complete action', () => {
    const html = renderToStaticMarkup(
      <MasterSalesAudioPlayer
        lessonId="lesson-1"
        initialProgress={12}
        durationSeconds={120}
        prevHref="/academy/master-sales-series/module-1/lesson-01"
        nextHref="/academy/master-sales-series/module-1/lesson-02"
      />,
    )
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-valuemin="0"')
    expect(html).toContain('aria-valuemax="120"')
    expect(html).toContain('aria-valuenow="12"')
    expect(html).toContain('aria-label="Back 15 seconds"')
    expect(html).toContain('aria-label="Forward 15 seconds"')
    expect(html).toContain('aria-label="Play"')
    expect(html).toContain('Mark Complete')
    expect(html).toContain('0.75x')
    expect(html).toContain('2.0x')
    expect(html).toContain('george-stage-blue-jacket.jpg')
    expect(html).toContain('<audio')
  })

  it('removes the lesson opt-in card and keeps worksheet links conditional', () => {
    const lesson = read('app/(member)/academy/master-sales-series/[moduleSlug]/[lessonSlug]/page.tsx')
    expect(lesson).not.toContain('MasterSalesBridgeCard')
    expect(lesson).toContain('MssModuleRail')
    expect(lesson).toContain('MssMobileModuleDrawer')
    expect(lesson).toContain('lesson.worksheet_path')
    expect(lesson).toContain('Key Takeaways')
    expect(lesson).toContain('3-Step Field Playbook')
    expect(lesson).toContain('mss-card-update')
  })
})
