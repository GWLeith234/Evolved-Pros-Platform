import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  canShowMasterSalesCard,
  canViewMasterSalesContent,
} from './masterSalesSeries'

const here = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(here, '../..')
const read = (rel: string) => readFileSync(resolve(webRoot, rel), 'utf8')

describe('Master Sales Series unpublished launch gate', () => {
  it('hides the academy card from non-admins while the course is unpublished', () => {
    expect(canShowMasterSalesCard({ role: 'member', coursePublished: false })).toBe(false)
    expect(canShowMasterSalesCard({ role: 'member', coursePublished: null })).toBe(false)
    expect(canShowMasterSalesCard({ role: null, coursePublished: false })).toBe(false)
  })

  it('shows the academy card to every member once the course is published', () => {
    expect(canShowMasterSalesCard({ role: 'member', coursePublished: true })).toBe(true)
    expect(canShowMasterSalesCard({ role: 'admin', coursePublished: true })).toBe(true)
  })

  it('lets only admins preview the unpublished card', () => {
    expect(canShowMasterSalesCard({ role: 'admin', coursePublished: false })).toBe(true)
  })

  it('returns notFound / 404 for non-admins while course or lesson is unpublished', () => {
    expect(canViewMasterSalesContent({
      role: 'member',
      coursePublished: false,
    })).toBe(false)
    expect(canViewMasterSalesContent({
      role: 'member',
      coursePublished: true,
      lessonPublished: false,
    })).toBe(false)
    expect(canViewMasterSalesContent({
      role: 'member',
      coursePublished: null,
    })).toBe(false)
  })

  it('lets non-admins view published course and lesson rows', () => {
    expect(canViewMasterSalesContent({
      role: 'member',
      coursePublished: true,
    })).toBe(true)
    expect(canViewMasterSalesContent({
      role: 'member',
      coursePublished: true,
      lessonPublished: true,
    })).toBe(true)
  })

  it('lets admins preview unpublished series content', () => {
    expect(canViewMasterSalesContent({
      role: 'admin',
      coursePublished: false,
      lessonPublished: false,
    })).toBe(true)
  })

  it('wires the unpublished gate into the academy card, series pages, and progress route', () => {
    const academy = read('app/(member)/academy/page.tsx')
    expect(academy).toContain('canShowMasterSalesCard')
    expect(academy).toContain('showMasterSalesCard')
    expect(academy).toContain('showMasterSales={showMasterSalesCard}')
    expect(academy).not.toMatch(/<MasterSalesSeriesCard\s*\/>/)

    const overview = read('app/(member)/academy/master-sales-series/page.tsx')
    expect(overview).toContain('canViewMasterSalesContent')
    expect(overview).toContain('notFound()')
    expect(overview).toContain('isAdmin')
    expect(overview).toContain('catalogFallbackLessons')

    const lesson = read('app/(member)/academy/master-sales-series/[moduleSlug]/[lessonSlug]/page.tsx')
    expect(lesson).toContain('canViewMasterSalesContent')
    expect(lesson).toContain('notFound()')
    expect(lesson).toContain('isAdmin')

    const progress = read('app/api/lessons/[lessonId]/progress/route.ts')
    expect(progress).toContain('canViewMasterSalesContent')
    expect(progress).not.toContain('!lesson.is_published && !isSeries')
  })
})
